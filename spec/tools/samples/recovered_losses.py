from samples import pick

NOTHING = {
    'phi_vent_loc_vc': '0', 'phi_th_BA_vc': '0', 'phi_pertes_vc_ds': [], 'phi_aux_vc_ds': [], 'phi_pertes_vc_2nd_e': [],
    'phi_dec_vc_sto': [], 'phi_dec_vc_gnr': [], 'Rat_surf_dp': [], 'phi_pertes_vc_dp': [], 'phi_aux_vc_dp': [],
    'Rat_surface_prim_e': [], 'phi_pertes_vc_prim_e': [], 'phi_aux_vc_dp_e': [], 'Rat_surf_gen': [], 'phi_vc_tot': [],
    'phi_pertes_vc_em': [], 'W_aux_vent_em': [],
}


def draw(rng):
    def some(*values):
        """One list for each kind of value, all of the same length."""
        n = rng.choice([0, 1, 1, 2, 3])
        return [[value() for _ in range(n)] for value in values]

    def loss():
        return pick(rng, -200, 600)

    def heat():
        return rng.choice(['0', pick(rng, 1, 80)])

    def share():
        return rng.choice(['1', '0', pick(rng, 0.05, 0.95, 2)])

    given = {'phi_vent_loc_vc': heat(), 'phi_th_BA_vc': heat()}
    given['phi_pertes_vc_ds'], given['phi_aux_vc_ds'] = some(loss, heat)
    given['phi_pertes_vc_2nd_e'], = some(loss)
    given['phi_dec_vc_sto'], = some(loss)
    given['phi_dec_vc_gnr'], = some(loss)
    given['Rat_surf_dp'], given['phi_pertes_vc_dp'], given['phi_aux_vc_dp'] = some(share, loss, heat)
    given['Rat_surface_prim_e'], given['phi_pertes_vc_prim_e'], given['phi_aux_vc_dp_e'] = some(share, loss, heat)
    given['Rat_surf_gen'], given['phi_vc_tot'] = some(share, loss)
    given['phi_pertes_vc_em'], given['W_aux_vent_em'] = some(loss, heat)
    return given


ALL = {
    'phi_vent_loc_vc': '20', 'phi_th_BA_vc': '35', 'phi_pertes_vc_ds': ['110', '-40'], 'phi_aux_vc_ds': ['12', '8'],
    'phi_pertes_vc_2nd_e': ['90', '70'], 'phi_dec_vc_sto': ['50', '55'], 'phi_dec_vc_gnr': ['14', '16'],
    'Rat_surf_dp': ['0.25', '0.5'], 'phi_pertes_vc_dp': ['400', '-120'], 'phi_aux_vc_dp': ['0', '10'],
    'Rat_surface_prim_e': ['0.2', '0.4'], 'phi_pertes_vc_prim_e': ['600', '300'], 'phi_aux_vc_dp_e': ['0', '15'],
    'Rat_surf_gen': ['0.25', '1'], 'phi_vc_tot': ['800', '60'],
    'phi_pertes_vc_em': ['-70', '18'], 'W_aux_vent_em': ['25', '0'],
}

# Cases chosen for a reason. The name says which.
NAMED = {
    'house-with-hot-water-pipes-only': {**NOTHING, 'phi_pertes_vc_2nd_e': ['97.7']},
    'hour-without-a-draw': {**NOTHING, 'phi_pertes_vc_2nd_e': ['0']},
    'house-with-a-ceiling-fan': {**NOTHING, 'phi_pertes_vc_2nd_e': ['97.7'], 'phi_th_BA_vc': '35'},
    'house-with-a-tank-indoors': {**NOTHING, 'phi_pertes_vc_2nd_e': ['97.7'], 'Rat_surf_gen': ['1'], 'phi_vc_tot': ['60']},
    'house-with-radiators': {**NOTHING, 'phi_pertes_vc_2nd_e': ['97.7'], 'phi_pertes_vc_ds': ['110'], 'phi_aux_vc_ds': ['12'],
                             'Rat_surf_dp': ['1'], 'phi_pertes_vc_dp': ['0'], 'phi_aux_vc_dp': ['0'], 'Rat_surf_gen': ['1'], 'phi_vc_tot': ['85']},
    'cooling-pipes-take-heat-from-the-room': {**NOTHING, 'phi_pertes_vc_ds': ['-90'], 'phi_aux_vc_ds': ['12']},
    'geocooling-with-a-fan-coil': {**NOTHING, 'phi_pertes_vc_em': ['-65'], 'W_aux_vent_em': ['25']},
    'geocooling-at-rest': {**NOTHING, 'phi_pertes_vc_em': ['5'], 'W_aux_vent_em': ['5']},
    'geocooling-ceiling': {**NOTHING, 'phi_pertes_vc_em': ['-90'], 'W_aux_vent_em': ['0']},
    'no-equipment': NOTHING,
    'everything-at-once': ALL,
    **{f'only-{name}': {**NOTHING, **{n: v if n == name or n.startswith('Rat') else ['0' for _ in v] if isinstance(v, list) else '0'
                                     for n, v in ALL.items()}} for name in ALL if not name.startswith('Rat')},
    'refused-negative-fan': {**ALL, 'phi_vent_loc_vc': '-1'},
    'refused-negative-ceiling-fan': {**ALL, 'phi_th_BA_vc': '-1'},
    'refused-negative-geocooling-fan': {**ALL, 'W_aux_vent_em': ['25', '-1']},
    'refused-negative-pump': {**ALL, 'phi_aux_vc_ds': ['12', '-1']},
    'refused-negative-shared-pump': {**ALL, 'phi_aux_vc_dp': ['0', '-1']},
    'refused-negative-shared-hot-water-pump': {**ALL, 'phi_aux_vc_dp_e': ['0', '-1']},
    **{f'refused-{name}-{word}': {**ALL, name: ['0.5', value]} for name in ALL if name.startswith('Rat')
       for word, value in (('below-0', '-0.1'), ('above-1', '1.1'))},
}
