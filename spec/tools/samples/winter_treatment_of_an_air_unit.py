from samples import pick

UNIT = {'theta_souf2': '13.4', 'omega_souf2': '0.004', 'q_m_sou_cond': '0.9', 'theta_ext': '2', 'Aut_ch': '1', 'i_rafnoc_active': '0', 'Is_prechaud': '1', 'T_ex_prechaud': '12', 'T_cons_prechaud': '18', 'type_hiver': 'none', 'omega_cons': '0'}


def unit(**changed):
    return {**UNIT, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    outdoors = float(pick(rng, -15, 18))
    before = round(outdoors + rng.uniform(0, 18), 1)
    kind = rng.choice(['none', 'steam', 'steam', 'evaporation', 'evaporation', 'evaporation'])
    return unit(theta_souf2=before, omega_souf2=pick(rng, 0.0005, 0.011, 4), q_m_sou_cond=rng.choice(['0', pick(rng, 0.02, 6, 2), pick(rng, 0.02, 6, 2), pick(rng, 0.02, 6, 2)]), theta_ext=outdoors, Aut_ch=rng.choice(['0', '1', '1', '1', '1']),
                i_rafnoc_active=rng.choice(['0', '0', '0', '0', '0', '1']), Is_prechaud=rng.choice(['0', '1', '1', '1']), T_ex_prechaud=pick(rng, 5, 18), T_cons_prechaud=pick(rng, 14, 24), type_hiver=kind,
                omega_cons='0' if kind == 'none' else rng.choice([pick(rng, 0.004, 0.009, 4), pick(rng, 0.004, 0.02, 4)]))


STEAM = {'type_hiver': 'steam', 'omega_cons': '0.007'}
WET = {'type_hiver': 'evaporation', 'omega_cons': '0.006'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'coil-only': unit(),
    'no-coil': unit(Is_prechaud='0'),
    'too-warm-outdoors-for-the-coil': unit(theta_ext='12.5'),
    'outdoors-at-the-limit-of-the-coil': unit(theta_ext='12'),
    'air-already-warm-enough': unit(theta_souf2='19'),
    'steam': unit(**STEAM),
    'steam-up-to-saturation': unit(**{**STEAM, 'omega_cons': '0.02'}),
    'steam-in-humid-air': unit(**STEAM, omega_souf2='0.008'),
    'water': unit(**WET),
    'water-up-to-80-percent': unit(**{**WET, 'omega_cons': '0.02'}),
    'water-in-humid-air': unit(**WET, omega_souf2='0.0065'),
    'water-without-a-coil': unit(**{**WET, 'omega_cons': '0.02'}, Is_prechaud='0', theta_souf2='8'),
    'water-in-saturated-air': unit(**{**WET, 'omega_cons': '0.02'}, omega_souf2='0.0135', Is_prechaud='0', theta_souf2='18'),
    'water-in-air-below-zero': unit(**{**WET, 'omega_cons': '0.02'}, Is_prechaud='0', theta_souf2='-4', omega_souf2='0.001', theta_ext='-6'),
    'water-in-very-dry-air': unit(**{**WET, 'omega_cons': '0.02'}, omega_souf2='0.00001'),
    'a-lot-of-water': unit(**{**WET, 'omega_cons': '0.02'}, q_m_sou_cond='30', T_cons_prechaud='35'),
    'not-the-heating-season': unit(**STEAM, Aut_ch='0'),
    'stronger-ventilation': unit(**WET, i_rafnoc_active='1'),
    'no-air': unit(**WET, q_m_sou_cond='0'),
    'refused-negative-flow': unit(q_m_sou_cond='-0.1'),
    'refused-half-a-season': unit(Aut_ch='0.5'),
    'refused-half-a-status': unit(i_rafnoc_active='0.5'),
    'refused-negative-humidity': unit(omega_cons='-0.001'),
    'refused-more-water-than-air': unit(omega_cons='1.1'),
    'refused-far-below-zero': unit(theta_souf2='-236'),
    'refused-water-in-air-of-61-degrees': unit(**WET, theta_souf2='61'),
    'refused-water-in-air-of-60-degrees': unit(**WET, theta_souf2='60'),
    'refused-water-in-air-of-minus-50-degrees': unit(**WET, Is_prechaud='0', theta_souf2='-50'),
    'refused-water-in-impossible-air': unit(**WET, omega_souf2='0.1'),
    'air-with-less-than-no-water': unit(**{**WET, 'omega_cons': '0.02'}, omega_souf2='-0.0005'),
    'refused-set-temperature-below-zero': unit(T_cons_prechaud='-1'),
    'coil-set-to-zero': unit(T_cons_prechaud='0', theta_souf2='-3', theta_ext='-6'),
}

AT_THE_LIMIT = {
    'domain: theta_souf2 > -C -> theta_souf2 >= -C': 'Refused either way: the formula divides by 0.',
}
