from samples import pick


def draw(rng):
    asked, before = pick(rng, 0, 15000, 0), '0' if rng.random() < 0.6 else pick(rng, 0, 5000, 0)
    total, first = float(asked) + float(before), round(rng.uniform(0, 1), 2)
    fuel = rng.random() < 0.4
    return {'Q_req_ecs': asked, 'Q_w_sto_unit_report': '0' if rng.random() < 0.6 else pick(rng, 0, total * 0.99, 0), 'Q_cons_strat': pick(rng, 0, 9000, 0), 'Q_cons_stock': pick(rng, 0, 9000, 0),
            'W_aux_pro_strat': pick(rng, 0, 200, 0), 'W_aux_pro_stock': pick(rng, 0, 200, 0), 'tau_charge_strat': str(first), 'tau_charge_stock': str(round(rng.uniform(0, 1 - first) * 0.99, 2)),
            'P_circu_prim': pick(rng, 0, 400, 0), 'id_engen_ap': 'other' if fuel else 'electricity', 'Q_cons_ap': rng.choice(['0', pick(rng, 0, 6000, 0)]),
            'W_aux_pro_ap': pick(rng, 0, 60, 0) if fuel else '0', 'Pe_strat': pick(rng, 0, 400, 0), 'Pe_stock': pick(rng, -50, 500, 0), 'Id_pos_gen': rng.choice(['0', '1']),
            'Q_report_hour_1': before, 'nbh_report_1': str(rng.choice([0, 3, 23, 24, 40]))}


FIRST = {'Q_req_ecs': '8000', 'Q_w_sto_unit_report': '0', 'Q_cons_strat': '1200', 'Q_cons_stock': '2300', 'W_aux_pro_strat': '30', 'W_aux_pro_stock': '55', 'tau_charge_strat': '0.3',
         'tau_charge_stock': '0.55', 'P_circu_prim': '200', 'id_engen_ap': 'electricity', 'Q_cons_ap': '900', 'W_aux_pro_ap': '0', 'Pe_strat': '130', 'Pe_stock': '90', 'Id_pos_gen': '1',
         'Q_report_hour_1': '0', 'nbh_report_1': '0'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'nothing-asked-and-nothing-used': {**FIRST, 'Q_req_ecs': '0', 'Q_cons_strat': '0', 'Q_cons_stock': '0', 'W_aux_pro_strat': '0', 'W_aux_pro_stock': '0', 'tau_charge_strat': '0', 'tau_charge_stock': '0', 'P_circu_prim': '0', 'Q_cons_ap': '0'},
    'all-that-was-asked-is-missing': {**FIRST, 'Q_w_sto_unit_report': '8000'},
    'a-full-hour-with-the-margin-for-rounding': {**FIRST, 'tau_charge_stock': '0.700000001'},
    'electric-backup': FIRST,
    'backup-on-gas': {**FIRST, 'id_engen_ap': 'other', 'W_aux_pro_ap': '25'},
    'hot-water-missing': {**FIRST, 'Q_w_sto_unit_report': '500'},
    'rest-of-the-hour-before-made-good': {**FIRST, 'Q_report_hour_1': '700'},
    'twenty-fourth-hour-with-water-missing': {**FIRST, 'Q_w_sto_unit_report': '500', 'nbh_report_1': '23'},
    'twenty-fifth-hour-with-water-missing': {**FIRST, 'Q_w_sto_unit_report': '500', 'nbh_report_1': '24'},
    'warning-that-stays': {**FIRST, 'nbh_report_1': '25'},
    'store-in-a-cold-room': {**FIRST, 'Id_pos_gen': '0'},
    'machine-busy-for-the-whole-hour': {**FIRST, 'tau_charge_stock': '0.7'},
    'refused-more-than-an-hour': {**FIRST, 'tau_charge_stock': '0.71'},
    'refused-negative-load': {**FIRST, 'tau_charge_strat': '-0.1'},
    'refused-more-missing-than-asked': {**FIRST, 'Q_w_sto_unit_report': '8001'},
    'refused-negative-rest': {**FIRST, 'Q_w_sto_unit_report': '-1'},
    'refused-negative-demand': {**FIRST, 'Q_req_ecs': '-1', 'Q_report_hour_1': '500'},
    'refused-machine-that-makes-electricity': {**FIRST, 'Q_cons_strat': '-1'},
    'refused-place-that-is-a-half': {**FIRST, 'Id_pos_gen': '0.5'},
    'refused-half-an-hour-counted': {**FIRST, 'nbh_report_1': '1.5'},
}
