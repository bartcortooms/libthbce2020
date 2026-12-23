from samples import pick

CONTROLS = ['none', 'manual', 'automatic-always-on', 'automatic-with-stop']
SPEEDS = ['stopped', 'super-low', 'low', 'middle', 'high']


def hour(*emitters, **group):
    """An hour of a group with these emitters."""
    return {**WINTER, **group, **{name: [emitter[name] for emitter in emitters] for name in FAN_COIL}}


def draw(rng):
    n = rng.choice([1, 1, 2, 3])
    mode = rng.choice(['heat', 'heat', 'cool', 'cool', 'nothing'])
    area = pick(rng, 20, 200, 0)
    left, emitters = 100, []
    # Often all emitters are alike: Eq. 810 gives each the same need per square metre, unless its back losses differ.
    alike, rate = rng.random() < 0.4, rng.choice([5, 15, 21, 30])
    for i in range(n):
        share = left if i == n - 1 else rng.randint(0, left)
        left -= share
        need = share * int(float(area)) * (rate if alike else rng.choice([5, 15, 19, 21, 30])) / 100
        low = rng.randint(5, 30)
        emitters.append({
            'Q_sys_ch_em': f'{need:.2f}' if mode == 'heat' else '0', 'Q_sys_fr_em': f'{-need:.2f}' if mode == 'cool' and need else '0',
            'Rat_eff_ch': str(share / 100), 'Rat_eff_fr': str(share / 100), 'id_em_chaud': '1' if alike else rng.choice('01'), 'id_em_froid': '1' if alike else rng.choice('01'),
            'Gest_VCV': rng.choice(CONTROLS[2:] if alike else [*CONTROLS, *CONTROLS[1:]]), 'i_spv': rng.choice('01'),
            'P_VCV_GV': str(3 * low), 'P_VCV_MV': str(2 * low), 'P_VCV_PV': str(low), 'P_VCV_SPV': rng.choice(['2', '3.5']),
            'Q_v_recirc_GV': str(30 * low), 'Q_v_recirc_MV': str(22 * low), 'Q_v_recirc_PV': str(12 * low), 'vitesse_1': rng.choice(SPEEDS)})
    return hour(*emitters, A_gr=area, Aut_ch_eff=rng.choice('011'), Aut_fr_eff=rng.choice('011'), i_relance=rng.choice('00001'),
                i_occ_zone=rng.choice('0111'), i_occ_zone_1=rng.choice('001'), id_bch=str(int(mode == 'heat')), id_bfr=str(int(mode == 'cool')),
                rho_i_g=pick(rng, 1.1, 1.25, 2))


WINTER = {'A_gr': '100', 'Aut_ch_eff': '1', 'Aut_fr_eff': '0', 'i_relance': '0', 'i_occ_zone': '1', 'i_occ_zone_1': '1', 'id_bch': '1', 'id_bfr': '0', 'rho_i_g': '1.2'}
SUMMER = {'Aut_ch_eff': '0', 'Aut_fr_eff': '1', 'id_bch': '0', 'id_bfr': '1'}
NO_NEED = {'id_bch': '0', 'id_bfr': '0'}
ARRIVAL = {'i_occ_zone_1': '0'}
FAN_COIL = {
    'Q_sys_ch_em': '1500', 'Q_sys_fr_em': '0', 'Rat_eff_ch': '1', 'Rat_eff_fr': '1', 'id_em_chaud': '1', 'id_em_froid': '1', 'Gest_VCV': 'automatic-with-stop', 'i_spv': '0',
    'P_VCV_GV': '60', 'P_VCV_MV': '40', 'P_VCV_PV': '25', 'P_VCV_SPV': '5', 'Q_v_recirc_GV': '900', 'Q_v_recirc_MV': '600', 'Q_v_recirc_PV': '360', 'vitesse_1': 'low',
}
MANUAL = {**FAN_COIL, 'Gest_VCV': 'manual'}
ALWAYS_ON = {**FAN_COIL, 'Gest_VCV': 'automatic-always-on'}
RADIATOR = {**FAN_COIL, 'Gest_VCV': 'none', 'id_em_froid': '0', 'Rat_eff_fr': '0'}
IDLE = {'Q_sys_ch_em': '0'}
COLD = {**IDLE, 'Q_sys_fr_em': '-2500'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'small-need': hour(FAN_COIL),
    'large-need': hour({**FAN_COIL, 'Q_sys_ch_em': '2500'}),
    'need-exactly-at-the-threshold': hour({**FAN_COIL, 'Q_sys_ch_em': '2000'}),
    'no-need': hour({**FAN_COIL, **IDLE}, **NO_NEED),
    'large-need-for-cold': hour({**FAN_COIL, **COLD}, **SUMMER),
    'small-need-for-cold': hour({**FAN_COIL, **COLD, 'Q_sys_fr_em': '-1500'}, **SUMMER),
    'need-for-cold-exactly-at-the-threshold': hour({**FAN_COIL, **COLD, 'Q_sys_fr_em': '-2000'}, **SUMMER),
    'restart': hour(FAN_COIL, i_relance='1'),
    'restart-with-manual-control': hour(MANUAL, i_relance='1'),
    'restart-without-a-fan': hour(RADIATOR, i_relance='1'),
    'always-on-with-a-large-need': hour({**ALWAYS_ON, 'Q_sys_ch_em': '2500'}),
    'always-on-without-need': hour({**ALWAYS_ON, **IDLE}, **NO_NEED),
    'always-on-without-need-at-super-low-speed': hour({**ALWAYS_ON, **IDLE, 'i_spv': '1'}, **NO_NEED),
    'always-on-with-a-super-low-speed-and-a-need': hour({**ALWAYS_ON, 'i_spv': '1'}),
    'super-low-speed-is-no-use-to-a-fan-that-stops': hour({**FAN_COIL, **IDLE, 'i_spv': '1'}, **NO_NEED),
    'manual-arrival-with-a-large-need': hour({**MANUAL, 'Q_sys_ch_em': '2500'}, **ARRIVAL),
    'manual-arrival-with-a-small-need': hour({**MANUAL, 'vitesse_1': 'middle'}, **ARRIVAL),
    'manual-arrival-without-need': hour({**MANUAL, **IDLE, 'vitesse_1': 'middle'}, **ARRIVAL, **NO_NEED),
    'manual-keeps-its-speed-as-the-need-grows': hour({**MANUAL, 'Q_sys_ch_em': '2500'}),
    'manual-keeps-its-speed-when-people-leave': hour({**MANUAL, 'vitesse_1': 'middle'}, i_occ_zone='0'),
    'manual-in-an-empty-zone': hour({**MANUAL, 'vitesse_1': 'middle'}, i_occ_zone='0', i_occ_zone_1='0'),
    'manual-after-a-restart': hour({**MANUAL, 'vitesse_1': 'high'}),
    'manual-after-a-restart-on-arrival': hour({**MANUAL, 'vitesse_1': 'high'}, **ARRIVAL),
    'manual-at-the-start-of-a-season': hour({**MANUAL, 'vitesse_1': 'stopped'}),
    'out-of-season': hour({**MANUAL, **IDLE}, **NO_NEED, Aut_ch_eff='0'),
    'restart-out-of-season': hour({**FAN_COIL, **IDLE}, **NO_NEED, Aut_ch_eff='0', i_relance='1'),
    'fan-that-only-heats-in-summer': hour({**ALWAYS_ON, **IDLE, 'id_em_froid': '0', 'Rat_eff_fr': '0'}, {**FAN_COIL, **COLD}, **SUMMER),
    'fan-that-only-cools-while-radiators-heat': hour(RADIATOR, {**FAN_COIL, **IDLE, 'id_em_chaud': '0', 'Rat_eff_ch': '0'}, Aut_fr_eff='1'),
    'fan-that-only-cools-in-winter': hour(RADIATOR, {**ALWAYS_ON, **IDLE, 'id_em_chaud': '0', 'Rat_eff_ch': '0'}),
    'two-fan-coils-with-different-control': hour({**FAN_COIL, 'Rat_eff_ch': '0.4', 'Q_sys_ch_em': '1000'}, {**MANUAL, 'Rat_eff_ch': '0.6', 'Q_sys_ch_em': '1000', 'P_VCV_PV': '15'}, **ARRIVAL),
    'two-fan-coils-with-the-same-control': hour({**FAN_COIL, 'Rat_eff_ch': '0.5', 'Q_sys_ch_em': '1500'}, {**FAN_COIL, 'Rat_eff_ch': '0.5', 'Q_sys_ch_em': '500'}),
    'two-fan-coils-that-pass-the-threshold-together': hour({**FAN_COIL, 'Rat_eff_ch': '0.4', 'Q_sys_ch_em': '1000'}, {**ALWAYS_ON, 'Rat_eff_ch': '0.6', 'Q_sys_ch_em': '1500'}),
    'fan-with-only-zeros': hour({**FAN_COIL, **{name: '0' for name in FAN_COIL if name.startswith(('P_VCV', 'Q_v_recirc'))}}),
    'group-without-emitters': hour(),
    'refused-negative-heat': hour({**FAN_COIL, 'Q_sys_ch_em': '-1'}),
    'refused-positive-cold': hour({**FAN_COIL, 'Q_sys_fr_em': '1'}),
    'refused-negative-power': hour({**FAN_COIL, 'P_VCV_MV': '-1'}),
    'refused-negative-flow': hour({**FAN_COIL, 'Q_v_recirc_PV': '-1'}),
    'refused-group-without-area': hour(FAN_COIL, A_gr='0'),
    'refused-air-without-density': hour(FAN_COIL, rho_i_g='0'),
    'refused-heated-and-cooled': hour(FAN_COIL, id_bfr='1'),
    'refused-half-a-season': hour(FAN_COIL, Aut_ch_eff='0.5'),
    'refused-half-a-restart': hour(FAN_COIL, i_relance='0.5'),
    'refused-half-occupied': hour(FAN_COIL, i_occ_zone='0.5'),
    'refused-half-a-use': hour({**FAN_COIL, 'id_em_chaud': '0.5'}),
    'refused-share-above-one': hour({**FAN_COIL, 'Rat_eff_ch': '1.1'}),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {}
