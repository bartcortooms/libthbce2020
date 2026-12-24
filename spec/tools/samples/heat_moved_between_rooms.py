from samples import pick


def digits(value, count=2):
    return format(round(value, count), 'f').rstrip('0').rstrip('.') if value else '0'


def draw(rng):
    cools = rng.random() < 0.8
    cold = float(pick(rng, 50, 12000, 0)) if cools else 0
    rest = float(pick(rng, 5, 60, 0))
    compressor = round(cold / rng.uniform(2, 6))
    season = rng.random() < 0.85
    usable = cold + 0.6 * compressor
    asked = rng.choice([0, float(pick(rng, 50, 12000, 0)), round(usable * rng.uniform(0.2, 1)), round(usable * rng.uniform(1, 1.6))]) if season else 0
    given = min(asked, float(pick(rng, 3000, 12000, 0)))
    work = round(given / rng.uniform(2, 5))
    used = work + rest if season else 0
    return {
        'Q_fou_fr': digits(cold), 'Q_cons_fr': digits(compressor + rest if cools else 0), 'W_aux_pro_fr': digits(rest if cools else 0),
        'tau_charge_froid': pick(rng, 0.05, 1, 2) if cools else '0', 'phi_rejet_froid': digits(cold + compressor),
        'appel_ch': '1' if season else '0', 'Q_req': digits(asked), 'Q_fou_appel': digits(given), 'Q_cons_appel': digits(used),
        'W_aux_pro_appel': digits(rest if season else 0), 'Q_rest_appel': digits(asked - given), 'tau_charge_appel': '1' if given < asked else pick(rng, 0.05, 1, 2) if given else '0',
        'eta_eff_appel': digits(given / used, 3) if used else '0', 'phi_rejet_appel': digits(work - given),
    }


# A VRF system that cools the south rooms: 3000 Wh of cold with 1000 Wh for the compressor and 40 Wh at rest. 3600 Wh of heat can be used.
# The north rooms ask for 2500 Wh.
ENOUGH = {
    'Q_fou_fr': '3000', 'Q_cons_fr': '1040', 'W_aux_pro_fr': '40', 'tau_charge_froid': '0.4', 'phi_rejet_froid': '4000',
    'appel_ch': '1', 'Q_req': '2500', 'Q_fou_appel': '2500', 'Q_cons_appel': '740', 'W_aux_pro_appel': '40', 'Q_rest_appel': '0',
    'tau_charge_appel': '0.3', 'eta_eff_appel': '3.378', 'phi_rejet_appel': '-1800',
}
# They ask for 6000 Wh: the machine works for them, and 3000 Wh of cold come free.
TOO_LITTLE = {**ENOUGH, 'Q_req': '6000', 'Q_fou_appel': '6000', 'Q_cons_appel': '1540', 'tau_charge_appel': '0.75', 'eta_eff_appel': '3.896', 'phi_rejet_appel': '-4500'}
NO_COLD = {**TOO_LITTLE, 'Q_fou_fr': '0', 'Q_cons_fr': '0', 'W_aux_pro_fr': '0', 'tau_charge_froid': '0', 'phi_rejet_froid': '0'}
NO_HEAT = {'Q_req': '0', 'Q_fou_appel': '0', 'Q_cons_appel': '40', 'tau_charge_appel': '0', 'eta_eff_appel': '0', 'phi_rejet_appel': '0'}
OFF = {**NO_HEAT, 'appel_ch': '0', 'Q_cons_appel': '0', 'W_aux_pro_appel': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'heat-of-the-cooling-is-enough': ENOUGH,
    'heat-of-the-cooling-is-too-little': TOO_LITTLE,
    'just-enough': {**ENOUGH, 'Q_req': '3600', 'Q_fou_appel': '3600', 'phi_rejet_appel': '-2600'},
    'a-little-too-little': {**ENOUGH, 'Q_req': '3600.5', 'Q_fou_appel': '3600.5', 'phi_rejet_appel': '-2600'},
    'enough-only-with-the-power-at-rest': {**ENOUGH, 'Q_req': '3612', 'Q_fou_appel': '3612', 'phi_rejet_appel': '-2600'},
    'cooling-without-heating': {**ENOUGH, **NO_HEAT},
    'heating-without-cooling': NO_COLD,
    'nothing-asked': {**NO_COLD, **NO_HEAT},
    'outside-the-heating-season': {**ENOUGH, **OFF},
    'outside-both-seasons': {**NO_COLD, **OFF},
    'demand-of-a-machine-that-is-not-called': {**TOO_LITTLE, 'appel_ch': '0'},
    'small-demand-of-a-machine-that-is-not-called': {**ENOUGH, 'appel_ch': '0'},
    'more-asked-than-the-machine-can-give': {**TOO_LITTLE, 'Q_req': '9000', 'Q_fou_appel': '7000', 'Q_cons_appel': '1890', 'Q_rest_appel': '2000', 'tau_charge_appel': '1', 'eta_eff_appel': '3.704', 'phi_rejet_appel': '-5150'},
    'more-cold-than-the-evaporator-takes': {
        'Q_fou_fr': '10000', 'Q_cons_fr': '3040', 'W_aux_pro_fr': '40', 'tau_charge_froid': '1', 'phi_rejet_froid': '13000', 'appel_ch': '1', 'Q_req': '12000', 'Q_fou_appel': '6000',
        'Q_cons_appel': '1540', 'W_aux_pro_appel': '40', 'Q_rest_appel': '6000', 'tau_charge_appel': '1', 'eta_eff_appel': '3.896', 'phi_rejet_appel': '-4500',
    },
    'enough-and-more-than-the-machine-could-give': {
        **ENOUGH, 'Q_fou_fr': '10000', 'Q_cons_fr': '3040', 'tau_charge_froid': '0.9', 'phi_rejet_froid': '13000', 'Q_req': '9000', 'Q_fou_appel': '7000',
        'Q_cons_appel': '1890', 'Q_rest_appel': '2000', 'tau_charge_appel': '1', 'eta_eff_appel': '3.704', 'phi_rejet_appel': '-5150',
    },
    'cold-asked-but-no-power': {**TOO_LITTLE, 'Q_fou_fr': '0', 'Q_cons_fr': '40', 'W_aux_pro_fr': '40', 'tau_charge_froid': '0', 'phi_rejet_froid': '0'},
    'no-power-at-rest': {**ENOUGH, 'Q_cons_fr': '1000', 'W_aux_pro_fr': '0', 'Q_cons_appel': '700', 'W_aux_pro_appel': '0'},
    'refused-call-that-is-no-mark': {**ENOUGH, 'appel_ch': '0.5'},
    'refused-negative-cold': {**ENOUGH, 'Q_fou_fr': '-1'},
    'refused-negative-electricity-for-cooling': {**ENOUGH, 'Q_cons_fr': '-1', 'W_aux_pro_fr': '-1'},
    'refused-negative-power-at-rest': {**ENOUGH, 'W_aux_pro_fr': '-1'},
    'refused-negative-load-for-cooling': {**ENOUGH, 'tau_charge_froid': '-0.1'},
    'refused-more-at-rest-than-in-all': {**ENOUGH, 'W_aux_pro_fr': '1041'},
    'refused-more-at-rest-than-in-all-for-heating': {**ENOUGH, 'W_aux_pro_appel': '741'},
    'refused-machine-that-cools-and-takes-heat': {**ENOUGH, 'phi_rejet_froid': '-1'},
    'refused-negative-demand': {**ENOUGH, 'Q_req': '-1', 'Q_fou_appel': '-1'},
    'refused-negative-heat': {**ENOUGH, 'Q_fou_appel': '-1'},
    'refused-negative-electricity-for-heating': {**ENOUGH, 'Q_cons_appel': '-1', 'W_aux_pro_appel': '-1'},
    'refused-negative-power-at-rest-for-heating': {**ENOUGH, 'W_aux_pro_appel': '-1'},
    'refused-negative-remainder': {**ENOUGH, 'Q_rest_appel': '-1'},
    'refused-negative-load-for-heating': {**ENOUGH, 'tau_charge_appel': '-0.1'},
    'refused-negative-cop': {**ENOUGH, 'eta_eff_appel': '-0.1'},
    'refused-more-heat-than-asked': {**ENOUGH, 'Q_fou_appel': '2501'},
    'refused-machine-that-heats-and-gives-heat': {**ENOUGH, 'phi_rejet_appel': '1'},
}
