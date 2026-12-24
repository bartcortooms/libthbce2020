from samples import pick


def draw(rng):
    n = rng.choice([1, 2, 2, 3])
    kind = rng.choice(['loop', 'loop', 'loop', 'traced', 'traced', 'none'])
    school = rng.random() < 0.3
    quiet = rng.random() < 0.15

    def some(value):
        return [value() for _ in range(n)]

    return {
        'Type_reseau': kind,
        'Q_w_2nd_e': some(lambda: '0' if quiet or rng.random() < 0.25 else pick(rng, 50, 6000, 0)),
        'A_gr_em': some(lambda: pick(rng, 20, 900)),
        'theta_2nd_e': some(lambda: rng.choice(['53', '53', '55', pick(rng, 40, 60)])),
        'i_ecs': some(lambda: rng.choice(['0', '0', '0', '1']) if school else '1'),
        'theta_ext': rng.choice(['20', pick(rng, -10, 38), pick(rng, -10, 38), pick(rng, -10, 38)]),
        'theta_cw': pick(rng, 5, 20), 'b_therm': rng.choice(['1', '0', pick(rng, 0.1, 0.95, 2), '1.2']),
        'U_prim_e': pick(rng, 0.1, 0.5, 2),
        'L_vc_prim_bcl_e': pick(rng, 0, 200), 'L_hvc_prim_bcl_e': rng.choice(['0', pick(rng, 1, 90)]),
        'L_vc_prim_trac_e': pick(rng, 0, 100), 'L_hvc_prim_trac_e': rng.choice(['0', pick(rng, 1, 45)]),
        'Is_rechauf_bcl_e': rng.choice(['0', '1']), 'Type_gest_circ_e': rng.choice(['0', '1']),
        'P_circ_e': pick(rng, 5, 150, 0), 'depart_ballon': rng.choice(['0', '0', '1']), 'theta_b4_centr_1': pick(rng, 10, 70),
    }


def flats(**changed):
    """Two groups of flats on one network. A list holds a value for each."""
    return {
        'Type_reseau': 'loop', 'Q_w_2nd_e': ['3200', '1300'], 'A_gr_em': ['600', '200'], 'theta_2nd_e': ['53', '53'], 'i_ecs': ['1', '1'],
        'theta_ext': '5', 'theta_cw': '10', 'b_therm': '0.8', 'U_prim_e': '0.2', 'L_vc_prim_bcl_e': '120', 'L_hvc_prim_bcl_e': '40',
        'L_vc_prim_trac_e': '60', 'L_hvc_prim_trac_e': '20', 'Is_rechauf_bcl_e': '0', 'Type_gest_circ_e': '0', 'P_circ_e': '60',
        'depart_ballon': '0', 'theta_b4_centr_1': '50', **changed,
    }


HOLIDAY = {'i_ecs': ['0', '0'], 'Q_w_2nd_e': ['0', '0']}

# Cases chosen for a reason. The name says which.
NAMED = {
    'flats-with-a-loop': flats(),
    'loop-from-a-tank-as-cold-as-the-mains': flats(depart_ballon='1', theta_b4_centr_1='10', L_vc_prim_bcl_e='0', b_therm='1', theta_ext='-20'),
    'flats-with-a-loop-and-a-heater-in-it': flats(Is_rechauf_bcl_e='1'),
    'flats-with-a-wire': flats(Type_reseau='traced'),
    'flats-without-shared-pipes': flats(Type_reseau='none'),
    'one-house': flats(Type_reseau='none', Q_w_2nd_e=['850'], A_gr_em=['100'], theta_2nd_e=['53'], i_ecs=['1']),
    'loop-at-night-without-a-draw': flats(Q_w_2nd_e=['0', '0']),
    'wire-at-night-without-a-draw': flats(Type_reseau='traced', Q_w_2nd_e=['0', '0']),
    'one-group-asks-for-nothing': flats(Q_w_2nd_e=['3200', '0']),
    'groups-that-need-different-temperatures': flats(theta_2nd_e=['50', '55']),
    'wire-with-groups-that-need-different-temperatures': flats(Type_reseau='traced', theta_2nd_e=['55', '50']),
    'pipes-outdoors': flats(b_therm='1', theta_ext='-3'),
    'wire-outdoors': flats(Type_reseau='traced', b_therm='1', theta_ext='-3'),
    'pipes-in-a-space-as-warm-as-the-rooms': flats(b_therm='0'),
    'pipes-inside-only': flats(L_hvc_prim_bcl_e='0'),
    'summer-afternoon': flats(theta_ext='34', theta_cw='17'),
    'school-in-its-holidays-with-a-pump-that-stops': flats(**HOLIDAY, Type_gest_circ_e='1'),
    'school-in-its-holidays-with-a-pump-that-runs': flats(**HOLIDAY),
    'school-in-its-holidays-with-a-wire': flats(**HOLIDAY, Type_reseau='traced'),
    'school-in-its-holidays-beside-a-flat': flats(i_ecs=['0', '1'], Q_w_2nd_e=['0', '1300'], Type_gest_circ_e='1'),
    'school-on-a-school-day-with-a-pump-that-can-stop': flats(Type_gest_circ_e='1'),
    'central-solar-tank': flats(depart_ballon='1', theta_b4_centr_1='61'),
    'cool-central-solar-tank': flats(depart_ballon='1', theta_b4_centr_1='18'),
    'cool-central-solar-tank-and-a-heater-in-the-loop': flats(depart_ballon='1', theta_b4_centr_1='18', Is_rechauf_bcl_e='1', theta_ext='20'),
    'loop-exactly-as-warm-as-the-rooms': flats(depart_ballon='1', theta_b4_centr_1='22.5', theta_ext='20'),
    'tank-mark-without-a-loop-has-no-effect': flats(Type_reseau='traced', depart_ballon='1', theta_b4_centr_1='61'),
    'loop-heater-mark-without-a-loop-has-no-effect': flats(Type_reseau='traced', Is_rechauf_bcl_e='1'),
    'no-length-no-insulation-value-no-pump': flats(L_vc_prim_bcl_e='0', L_hvc_prim_bcl_e='0', L_vc_prim_trac_e='0', L_hvc_prim_trac_e='0', U_prim_e='0', P_circ_e='0'),
    'network-of-a-group-without-area': flats(A_gr_em=['600', '0']),
    'refused-no-network': flats(Q_w_2nd_e=[], A_gr_em=[], theta_2nd_e=[], i_ecs=[]),
    'refused-negative-demand': flats(Q_w_2nd_e=['3200', '-5']),
    'refused-negative-area': flats(A_gr_em=['600', '-1']),
    'refused-no-area': flats(A_gr_em=['0', '0']),
    'refused-negative-insulation-value': flats(U_prim_e='-0.1'),
    'refused-negative-length': flats(L_vc_prim_bcl_e='-1'),
    'refused-negative-length-outside': flats(L_hvc_prim_bcl_e='-1'),
    'refused-negative-length-of-a-wire': flats(L_vc_prim_trac_e='-1'),
    'refused-negative-length-of-a-wire-outside': flats(L_hvc_prim_trac_e='-1'),
    'refused-negative-pump': flats(P_circ_e='-1'),
    'refused-half-a-day': flats(i_ecs=['0.5', '1']),
    'refused-half-a-loop-heater': flats(Is_rechauf_bcl_e='0.5'),
    'refused-half-a-pump-control': flats(Type_gest_circ_e='0.5'),
    'refused-half-a-tank': flats(depart_ballon='0.5'),
}

AT_THE_LIMIT = {
    'domain: A_dess_e > 0 -> A_dess_e >= 0': 'an area of 0 has no shares: Eq. 1737 divides by it, so such a case is refused either way',
}
