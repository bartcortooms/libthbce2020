from samples import pick

LODGING = {'1', '2', '8', '9', '19', '20'}
# Highest share of the area that fans may serve by day and by night (Table 257), for the uses that are drawn.
SHARES = {'1': (0.6, 0.4), '2': (0.54, 0.36), '3': (0.7, 0), '8': (0.728, 0.728), '13': (0.7, 0.7), '19': (0.6, 0.5), '20': (0.75, 0.45), '23': (0.7, 0.6)}

FAN = {
    'N_br_p': '2', 'Rat_br_p_fourni': '0.3', 'Us_p': 'day', 'mode_gestion_br_p': 'manual',
    'Dtheta_op_1_br_p': '1.5', 'Dtheta_op_2_br_p': '3', 'Dtheta_op_3_br_p': '0.5', 'theta_op_dec_br_p_aut': '27',
    'type_P_elec_br_p_max': 'certified', 'P_elec_br_p_max': '40', 'type_Qv_air_br_p_max': 'certified', 'Qv_air_br_p_max': '6000',
    'position_previous': '0',
}


def fan(**changed):
    return {**FAN, **changed}


def hour(*fans, end=15, op='28', **changed):
    """One hour of a house of 90 m² in the comfort period. `end` is its end in legal time, 0 for midnight."""
    given = {
        'calculation': 'Th-D', 'Usage_number': '1', 'i_occ_zone': '1', 'Hleg': str(end), 'Hleg_deb': str((end - 1) % 24),
        'is_confort_adaptatif': '1', 'Aut_fr_pro': '0', 'is_climatise_gr': '0', 'theta_iifr_plus': '26', 'dtheta_conf_adapt': '0',
        'A_gr': '90', 'Vol': '225', 'theta_op_1': op, 'theta_i_1': '28', 'theta_rm_1': '28', **changed,
        **{name: [item[name] for item in fans] for name in FAN},
    }
    return {**given, 'i_hebergement': changed.get('i_hebergement', '1' if given['Usage_number'] in LODGING else '0')}


def draw(rng):
    usage = rng.choice(['1', '1', '2', *SHARES])
    day, night = SHARES[usage]
    both = rng.random() < 0.3
    uses = ['day-and-night'] * rng.randint(1, 2) if both else [rng.choice(['day', 'night'] if night else ['day']) for _ in range(rng.choice([0, 1, 2, 2, 3, 3, 4]))]
    room = {'day-and-night': 1, 'day': day, 'night': night}
    fans = [fan(
        N_br_p=str(rng.randint(1, 5)), Rat_br_p_fourni=pick(rng, 0.05, room[use] / uses.count(use) - 0.01, 2), Us_p=use,
        mode_gestion_br_p=rng.choice(['manual', 'thermostat', 'automatic']),
        Dtheta_op_1_br_p=pick(rng, 0, 3), Dtheta_op_2_br_p=pick(rng, 0, 4), Dtheta_op_3_br_p=pick(rng, 0, 2), theta_op_dec_br_p_aut=pick(rng, 24, 29),
        type_P_elec_br_p_max=rng.choice(['certified', 'justified', 'declared']), P_elec_br_p_max=pick(rng, 10, 90, 0),
        type_Qv_air_br_p_max=rng.choice(['certified', 'justified', 'declared']), Qv_air_br_p_max=pick(rng, 1500, 14000, 0),
        position_previous=rng.choice(['0', '1', '2'])) for use in uses]
    setpoint, gap = rng.choice(['26', '26', '28', '24.5']), pick(rng, 0, 2)
    # Most rooms are near the limits of the fans.
    op = round(float(setpoint) + float(gap) + rng.uniform(-3, 6), 1)
    return hour(
        *fans, end=rng.choice([0, 3, 6, 7, 22, 23]) if rng.random() < 0.6 else rng.randint(0, 23), op=str(op),
        calculation=rng.choice(['Th-D'] * 7 + ['Th-C'] * 2 + ['Th-B']), Usage_number=usage,
        i_occ_zone='0' if rng.random() < 0.07 else '1', is_confort_adaptatif='0' if rng.random() < 0.07 else '1', Aut_fr_pro=rng.choice(['0', '1']),
        theta_iifr_plus=setpoint, dtheta_conf_adapt=gap, A_gr=pick(rng, 25, 200, 0), Vol=pick(rng, 70, 600, 0),
        theta_i_1=str(round(op + rng.uniform(-1.5, 1.5), 1)), theta_rm_1=str(round(op + rng.uniform(-1.5, 1.5), 1)))


NIGHT = {'Us_p': 'night', 'Rat_br_p_fourni': '0.2'}
STUDIO = {'Us_p': 'day-and-night', 'Rat_br_p_fourni': '1', 'N_br_p': '1', 'Qv_air_br_p_max': '5000'}
ONE_ROOM = {'A_gr': '15', 'Vol': '37.5', 'Usage_number': '2'}

# Cases chosen for a reason. The name says which. By hand with a setpoint of 26: stop at 25, start at 27, full speed at 31.
NAMED = {
    'no-fans': hour(),
    'house-in-the-afternoon': hour(fan()),
    'exactly-at-the-start-temperature': hour(fan(), op='27'),
    'exactly-at-the-stop-temperature': hour(fan(position_previous='1'), op='25'),
    'just-below-the-stop-temperature': hour(fan(position_previous='2'), op='24.9'),
    'exactly-at-full-speed': hour(fan(), op='31'),
    'stays-at-full-speed-while-it-cools': hour(fan(position_previous='2'), op='28'),
    'stays-off-while-it-warms': hour(fan(position_previous='0'), op='26'),
    'adaptive-limit-moves-the-start': hour(fan(), op='28', dtheta_conf_adapt='1.5'),
    'thermostat-with-its-own-settings': hour(fan(mode_gestion_br_p='thermostat'), op='29.5'),
    'thermostat-exactly-at-its-stop': hour(fan(mode_gestion_br_p='thermostat', position_previous='1'), op='25'),
    'fully-automatic-ignores-the-limit': hour(fan(mode_gestion_br_p='automatic'), op='28', dtheta_conf_adapt='2'),
    'radiant-warmer-than-air': hour(fan(), theta_rm_1='30'),
    'radiant-cooler-than-air': hour(fan(), theta_rm_1='26'),
    'declared-numbers': hour(fan(type_P_elec_br_p_max='declared', type_Qv_air_br_p_max='declared')),
    'justified-numbers': hour(fan(type_P_elec_br_p_max='justified', type_Qv_air_br_p_max='justified')),
    'ten-fans-use-ten-times-the-power': hour(fan(N_br_p='10')),
    'one-fan-serves-15-m2': hour(fan(N_br_p='1')),
    # 0.0032 × 0.6 × Qv × 2 / (240 × 0.3) = 0.2 m/s for Qv = 3750.
    'air-exactly-at-the-threshold': hour(fan(Qv_air_br_p_max='3750'), Vol='240'),
    'air-just-above-the-threshold': hour(fan(Qv_air_br_p_max='3800'), Vol='240'),
    'two-types-by-day': hour(fan(Rat_br_p_fourni='0.2'), fan(Rat_br_p_fourni='0.35', N_br_p='3', mode_gestion_br_p='automatic', Qv_air_br_p_max='9000', P_elec_br_p_max='65')),
    'day-and-night-types-by-day': hour(fan(), fan(**NIGHT)),
    'day-and-night-types-at-22-to-23': hour(fan(), fan(**NIGHT), end=23),
    'hour-that-ends-at-22': hour(fan(), fan(**NIGHT), end=22),
    'hour-that-ends-at-6': hour(fan(), fan(**NIGHT, position_previous='1'), end=6),
    'hour-from-6-to-7': hour(fan(), fan(**NIGHT, position_previous='1'), end=7),
    'night-without-full-speed': hour(fan(**NIGHT), end=23, op='32'),
    'night-automatic-without-full-speed': hour(fan(**NIGHT, mode_gestion_br_p='thermostat'), end=3, op='32'),
    'sleeper-leaves-the-fan-on': hour(fan(**NIGHT, position_previous='1'), end=3, op='23'),
    'sleeper-leaves-the-fan-off': hour(fan(**NIGHT), end=3, op='30'),
    'sleeper-until-6-h': hour(fan(**NIGHT), end=6, op='30'),
    'sleeper-from-23-h-midnight-called-0': hour(fan(**NIGHT), end=0, op='30'),
    'sleeper-from-23-h-midnight-called-24': hour(fan(**NIGHT), op='30', Hleg='24', Hleg_deb='23'),
    'empty-house-at-night': hour(fan(**NIGHT, position_previous='1'), end=3, op='28', i_occ_zone='0'),
    'empty-house-by-day': hour(fan(position_previous='1'), i_occ_zone='0'),
    'outside-the-comfort-period': hour(fan(), is_confort_adaptatif='0', Aut_fr_pro='1'),
    'energy-use-without-a-cooling-season': hour(fan(), calculation='Th-C'),
    'energy-use-in-a-cooling-season': hour(fan(), calculation='Th-C', is_confort_adaptatif='0', Aut_fr_pro='1'),
    'bbio-has-no-fans': hour(fan(), calculation='Th-B', Aut_fr_pro='1'),
    'studio-by-day': hour(fan(**STUDIO), **ONE_ROOM),
    'studio-by-night-at-32-degrees': hour(fan(**STUDIO, mode_gestion_br_p='automatic'), end=2, op='32', **ONE_ROOM),
    'fans-in-every-bedroom': hour(fan(Us_p='night', Rat_br_p_fourni='0.4', N_br_p='3', position_previous='1'), end=2),
    'fans-in-every-living-room': hour(fan(Rat_br_p_fourni='0.6', N_br_p='4')),
    'office': hour(fan(Rat_br_p_fourni='0.5', N_br_p='3'), Usage_number='3'),
    'night-shift-at-full-speed': hour(fan(**NIGHT), end=3, op='32', Usage_number='23'),
    'cooled-group-without-fans': hour(is_climatise_gr='1', calculation='Th-C', Aut_fr_pro='1'),
    'refused-fans-in-a-cooled-group': hour(fan(), is_climatise_gr='1'),
    'refused-more-than-the-occupied-area': hour(fan(Rat_br_p_fourni='0.61', N_br_p='9')),
    'refused-too-large-rooms-with-few-fans': hour(fan(Rat_br_p_fourni='0.7')),
    'refused-too-many-bedrooms': hour(fan(Us_p='night', Rat_br_p_fourni='0.41', N_br_p='9')),
    'refused-night-fans-in-an-office': hour(fan(**NIGHT), Usage_number='3'),
    'refused-two-studios-in-one': hour(fan(**STUDIO), fan(**STUDIO), **ONE_ROOM),
    'refused-studio-fans-beside-others': hour(fan(Us_p='day-and-night'), fan()),
    'refused-no-fans-of-a-type': hour(fan(N_br_p='0')),
    'refused-half-a-fan': hour(fan(N_br_p='1.5')),
    'refused-fans-that-serve-nothing': hour(fan(Rat_br_p_fourni='0')),
    'refused-fan-without-air': hour(fan(Qv_air_br_p_max='0')),
    'refused-negative-difference': hour(fan(Dtheta_op_1_br_p='-1')),
    'refused-unknown-position': hour(fan(position_previous='0.6')),
    'refused-no-floor': hour(fan(), A_gr='0'),
    'refused-no-volume': hour(fan(), Vol='0'),
    'refused-no-floor-and-no-fans': hour(A_gr='0'),
    'refused-no-volume-and-no-fans': hour(Vol='0'),
    'refused-indicator-of-one-half': hour(fan(), is_confort_adaptatif='0.5'),
    'refused-start-and-end-do-not-fit': hour(fan(), Hleg='15', Hleg_deb='15'),
    'free-fan-and-settings-of-zero': hour(fan(P_elec_br_p_max='0', mode_gestion_br_p='thermostat', Dtheta_op_1_br_p='0', Dtheta_op_2_br_p='0', Dtheta_op_3_br_p='0'), op='26'),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: Hleg_deb < one_day -> Hleg_deb <= one_day': 'Refused either way: no end of the hour fits a start of 24.',
    'domain: Rat_br_p_fourni > 0 -> Rat_br_p_fourni >= 0': 'Refused either way: the air changes are divided by it.',
}
