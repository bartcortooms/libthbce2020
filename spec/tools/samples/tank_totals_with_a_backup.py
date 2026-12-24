from samples import pick


def draw(rng):
    use = rng.choice(['heating', 'heating', 'hot-water', 'both', 'both'])
    rooms = '0' if use == 'hot-water' or rng.random() < 0.2 else pick(rng, 50, 9000, 0)
    water = '0' if use == 'heating' or rng.random() < 0.2 else pick(rng, 50, 6000, 0)
    used = 0 if rng.random() < 0.3 else rng.randint(50, 4000)
    return {
        'type_prod_stockage': rng.choice(['backup-inside', 'second-tank']), 'id_fou_sto': use, 'id_engen_ap': rng.choice(['electricity', 'electricity', 'other']),
        'Q_req_CH': rooms, 'Q_req_ECS': water, 'Nb_assembl': rng.choice('11124'),
        'Q_cons_ap': str(used), 'W_aux_pro_ap': str(rng.choice((0, 0, rng.randint(0, 90)))), 'phi_vc_ap': str(rng.choice((0, 0, rng.randint(5, 300)))),
        'phi_pertes_secondaire': pick(rng, -5, 120), 'Id_pos_gen': rng.choice('01'),
        'Q_cef_1_50_base': '0' if use == 'hot-water' else pick(rng, 0, 3000, 0), 'Q_cef_3_50_base': '0' if use == 'heating' else pick(rng, 0, 3000, 0),
        'phi_vc_sto_base': pick(rng, -5, 200), 'phi_vc_gnr_base': str(rng.choice((0, rng.randint(5, 300)))),
    }


# A heat pump used 900 Wh for a buffer tank, and an electric element in a second tank 600 Wh.
ROOMS = {'type_prod_stockage': 'second-tank', 'id_fou_sto': 'heating', 'id_engen_ap': 'electricity', 'Q_req_CH': '3000', 'Q_req_ECS': '0', 'Nb_assembl': '1', 'Q_cons_ap': '600',
         'W_aux_pro_ap': '0', 'phi_vc_ap': '0', 'phi_pertes_secondaire': '40', 'Id_pos_gen': '1', 'Q_cef_1_50_base': '900', 'Q_cef_3_50_base': '0', 'phi_vc_sto_base': '55', 'phi_vc_gnr_base': '0'}
WATER = {**ROOMS, 'id_fou_sto': 'hot-water', 'Q_req_CH': '0', 'Q_req_ECS': '2000', 'Q_cef_1_50_base': '0', 'Q_cef_3_50_base': '900'}
BOTH = {**ROOMS, 'id_fou_sto': 'both', 'Q_req_ECS': '1000', 'Q_cef_1_50_base': '675', 'Q_cef_3_50_base': '225'}
BOILER = {'id_engen_ap': 'other', 'Q_cons_ap': '700', 'W_aux_pro_ap': '20', 'phi_vc_ap': '35'}

NAMED = {
    'second-tank-for-the-heating': ROOMS,
    'second-tank-for-hot-water': WATER,
    'second-tank-for-both': BOTH,
    'backup-inside': {**ROOMS, 'type_prod_stockage': 'backup-inside', 'phi_pertes_secondaire': '0'},
    'backup-inside-ignores-the-losses-of-another-tank': {**ROOMS, 'type_prod_stockage': 'backup-inside'},
    'boiler-as-the-backup': {**BOTH, **BOILER},
    'boiler-for-the-heating': {**ROOMS, **BOILER},
    'boiler-for-hot-water': {**WATER, **BOILER},
    'heat-pump-as-the-backup': {**BOTH, 'W_aux_pro_ap': '15'},
    'hour-without-a-demand-in-a-buffer': {**ROOMS, 'Q_req_CH': '0'},
    'hour-without-a-demand-in-a-tank-for-hot-water': {**WATER, 'Q_req_ECS': '0'},
    'hour-without-a-demand-in-a-tank-for-both': {**BOTH, 'Q_req_CH': '0', 'Q_req_ECS': '0', 'Q_cef_1_50_base': '0', 'Q_cef_3_50_base': '900'},
    'backup-that-rests': {**BOTH, 'Q_cons_ap': '0'},
    'three-pairs-of-tanks': {**BOTH, 'Nb_assembl': '3', 'phi_vc_ap': '10'},
    'outside-the-heated-volume': {**ROOMS, 'Id_pos_gen': '0', 'phi_vc_sto_base': '0'},
    'second-tank-colder-than-the-room': {**ROOMS, 'phi_pertes_secondaire': '-3'},
    'refused-no-tank': {**ROOMS, 'Nb_assembl': '0'},
    'refused-one-tank-and-a-half': {**ROOMS, 'Nb_assembl': '1.5'},
    'refused-position-2': {**ROOMS, 'Id_pos_gen': '2'},
    'refused-negative-demand-for-hot-water': {**BOTH, 'Q_req_ECS': '-1'},
    'refused-negative-demand-for-the-rooms': {**BOTH, 'Q_req_CH': '-1'},
    'refused-hot-water-from-a-buffer': {**ROOMS, 'Q_req_ECS': '100'},
    'refused-heating-from-a-tank-for-hot-water': {**WATER, 'Q_req_CH': '100'},
    'refused-backup-that-makes-energy': {**ROOMS, 'Q_cons_ap': '-1'},
    'refused-auxiliaries-that-make-electricity': {**ROOMS, 'W_aux_pro_ap': '-1'},
    'refused-backup-that-takes-heat-from-the-rooms': {**ROOMS, 'phi_vc_ap': '-1'},
    'refused-main-heater-that-takes-heat-from-the-rooms': {**ROOMS, 'phi_vc_gnr_base': '-1'},
    'refused-main-heater-that-makes-electricity-for-the-rooms': {**ROOMS, 'Q_cef_1_50_base': '-1'},
    'refused-main-heater-that-makes-electricity-for-hot-water': {**WATER, 'Q_cef_3_50_base': '-1'},
    'refused-heating-by-the-main-heater-of-a-tank-for-hot-water': {**WATER, 'Q_cef_1_50_base': '10'},
    'refused-hot-water-by-the-main-heater-of-a-buffer': {**ROOMS, 'Q_cef_3_50_base': '10'},
}

AT_THE_LIMIT = {}
