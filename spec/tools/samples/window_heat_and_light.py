from samples import pick


def ratio(rng):
    return rng.choice(['0', '1', '0.5', pick(rng, 0, 1, 2), pick(rng, 0, 1, 2)])


def solar(rng):
    """The three parts of a solar factor. Together they stay below 1."""
    return [pick(rng, 0, 0.6, 2), pick(rng, 0, 0.2, 2), rng.choice(['0', pick(rng, 0, 0.15, 2)])]


def light(rng, kind):
    """A light transmission and its diffused part: none, all or some of it."""
    whole = pick(rng, 0, 0.8, 2)
    return [whole, {'clear': '0', 'diffusing': whole, 'mixed': str(round(float(whole) * rng.choice([0.25, 0.5]), 4))}[kind]]


def draw(rng):
    protection = rng.choice(['none', 'shutter', 'roller-blind', 'roller-blind', 'venetian-blind', 'venetian-blind'])
    side = rng.choice(['outdoors', 'outdoors', 'buffer'])
    kind = rng.choice(['clear', 'diffusing', 'mixed', 'mixed'])

    def behind(value):
        return value if side == 'buffer' else '1'
    bare, bare_light = solar(rng), light(rng, kind)
    # Eq. 214: only a venetian blind treats the three kinds of sunlight differently.
    one, one_light = solar(rng), light(rng, kind)
    each = [solar(rng) if protection == 'venetian-blind' else one for _ in range(3)]
    direct, reflected = [light(rng, kind) if protection == 'venetian-blind' else one_light for _ in range(2)]
    return {
        'A_b': pick(rng, 0.2, 9, 1), 'beta_b': '90' if protection == 'venetian-blind' else rng.choice(['0', '20', '30', '36', '45', '55', '60', '80', '90']),
        'U_sp_vert': pick(rng, 0.7, 3, 1), 'U_sp_horiz': pick(rng, 0.8, 4, 1), 'U_ap_vert': pick(rng, 0.5, 2.5, 1), 'U_ap_horiz': pick(rng, 0.6, 3, 1),
        'other_side': side, 'b_therm_b': behind(pick(rng, -2, 1, 2)), 'b_solaire_b': behind(pick(rng, 0, 0.9, 2)), 'b_ecl_b': behind(pick(rng, 0, 0.9, 2)),
        'protection': protection, 'management': rng.choice(['manual', 'automatic']),
        'partGPM': ratio(rng), 'Rprot1_partGPM': ratio(rng), 'Rprot1_1_partGPM': ratio(rng),
        'second_protection': 'absent' if rng.choice(['absent', 'present']) == 'absent' or protection == 'none' else 'present', 'Rprot2': ratio(rng),
        'Drp_b': rng.choice(['0', pick(rng, 0, 800, 0)]), 'Dfp_b': pick(rng, 0, 300, 0), 'Rrp_b': pick(rng, 0, 100, 0),
        'Erp_b': rng.choice(['0', pick(rng, 0, 80000, -2), pick(rng, 0, 80000, -2)]), 'Efp_b': pick(rng, 0, 30000, -2),
        'Errp_b': rng.choice(['0', pick(rng, 0, 10000, -2), pick(rng, 0, 10000, -2)]), 'Q_er_b': pick(rng, -110, 20, 1),
        'Sw1_sp': bare[0], 'Sw2_sp': bare[1], 'Sw3_sp': bare[2],
        **{f'Sw{part + 1}_ap_{ray}': each[i][part] for part in range(3) for i, ray in enumerate(('dir', 'dif', 'ref'))},
        'Tli_sp': bare_light[0], 'Tlid_sp': bare_light[1], 'Tli_ap_dir': direct[0], 'Tlid_ap_dir': direct[1],
        'Tld_ap_dif': pick(rng, 0, 0.8, 2) if protection == 'venetian-blind' else one_light[0],
        'Tld_ap_ref': reflected[0], 'Tlid_ap_ref': reflected[1],
    }


# A window to the south on a sunny day, double glazing, with an opaque shutter that is open.
SHUTTER = {
    'A_b': '2', 'beta_b': '90', 'U_sp_vert': '1.3', 'U_sp_horiz': '1.7', 'U_ap_vert': '1.1', 'U_ap_horiz': '1.4',
    'other_side': 'outdoors', 'b_therm_b': '1', 'b_solaire_b': '1', 'b_ecl_b': '1',
    'protection': 'shutter', 'management': 'manual', 'partGPM': '1', 'Rprot1_partGPM': '0', 'Rprot1_1_partGPM': '0',
    'second_protection': 'absent', 'Rprot2': '0',
    'Drp_b': '400', 'Dfp_b': '100', 'Rrp_b': '50', 'Erp_b': '40000', 'Efp_b': '12000', 'Errp_b': '5000', 'Q_er_b': '0',
    'Sw1_sp': '0.4', 'Sw2_sp': '0.05', 'Sw3_sp': '0',
    'Sw1_ap_dir': '0', 'Sw1_ap_dif': '0', 'Sw1_ap_ref': '0', 'Sw2_ap_dir': '0.04', 'Sw2_ap_dif': '0.04', 'Sw2_ap_ref': '0.04',
    'Sw3_ap_dir': '0', 'Sw3_ap_dif': '0', 'Sw3_ap_ref': '0',
    'Tli_sp': '0.5', 'Tlid_sp': '0', 'Tli_ap_dir': '0', 'Tlid_ap_dir': '0', 'Tld_ap_dif': '0', 'Tld_ap_ref': '0', 'Tlid_ap_ref': '0',
}
# The same window with a cloth blind inside, which lets a little light through and warms the air behind it.
CLOTH = {
    **SHUTTER, 'protection': 'roller-blind', 'Rprot1_partGPM': '0.6', 'Rprot1_1_partGPM': '0.2', 'partGPM': '0.7',
    'Sw1_ap_dir': '0.1', 'Sw1_ap_dif': '0.1', 'Sw1_ap_ref': '0.1', 'Sw2_ap_dir': '0.12', 'Sw2_ap_dif': '0.12', 'Sw2_ap_ref': '0.12',
    'Sw3_ap_dir': '0.08', 'Sw3_ap_dif': '0.08', 'Sw3_ap_ref': '0.08',
    'Tli_ap_dir': '0.15', 'Tlid_ap_dir': '0.1', 'Tld_ap_dif': '0.15', 'Tld_ap_ref': '0.15', 'Tlid_ap_ref': '0.1',
}
# With a venetian blind, whose slats treat the sun, the sky and the ground differently.
SLATS = {
    **CLOTH, 'protection': 'venetian-blind', 'partGPM': '1', 'Rprot1_partGPM': '1',
    'Sw1_ap_dir': '0.03', 'Sw1_ap_dif': '0.08', 'Sw1_ap_ref': '0.14', 'Sw2_ap_dir': '0.1', 'Sw2_ap_dif': '0.09', 'Sw2_ap_ref': '0.07',
    'Sw3_ap_dir': '0.06', 'Sw3_ap_dif': '0.05', 'Sw3_ap_ref': '0.04',
    'Tli_ap_dir': '0.05', 'Tlid_ap_dir': '0.04', 'Tld_ap_dif': '0.12', 'Tld_ap_ref': '0.2', 'Tlid_ap_ref': '0.12',
}
ROOF = {**SHUTTER, 'beta_b': '40', 'Rrp_b': '10', 'Errp_b': '1000', 'Q_er_b': '-60'}
SUNSPACE = {**CLOTH, 'other_side': 'buffer', 'b_therm_b': '0.6', 'b_solaire_b': '0.5', 'b_ecl_b': '0.7'}
AUTOMATIC = {**CLOTH, 'management': 'automatic', 'partGPM': '0.4', 'Rprot1_partGPM': '0.5'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'shutter-open': SHUTTER,
    'shutter-closed-at-night': {
        **SHUTTER, 'Rprot1_partGPM': '1', 'Q_er_b': '0', **{k: '0' for k in ('Drp_b', 'Dfp_b', 'Rrp_b', 'Erp_b', 'Efp_b', 'Errp_b')}},
    'shutter-closed-in-the-sun': {**SHUTTER, 'Rprot1_partGPM': '1'},
    'no-protection-ignores-its-ratios': {**CLOTH, 'protection': 'none'},
    'cloth-blind-partly-closed': CLOTH,
    'nobody-at-home': {**CLOTH, 'partGPM': '0'},
    'glare-protection': {**CLOTH, 'second_protection': 'present', 'Rprot2': '0.5'},
    'glare-protection-open': {**CLOTH, 'second_protection': 'present'},
    'refused-glare-protection-alone': {**CLOTH, 'protection': 'none', 'second_protection': 'present', 'Rprot2': '1'},
    'absent-glare-protection-ignores-its-ratio': {**CLOTH, 'Rprot2': '0.5'},
    'venetian-blind-closed': SLATS,
    'venetian-blind-partly-closed': {**SLATS, 'Rprot1_partGPM': '0.5'},
    'automatic-protection-half-closed': {**AUTOMATIC, 'beta_b': '40', 'Rprot1_1_partGPM': '0.5', 'Q_er_b': '-60'},
    'automatic-protection-closed': {**AUTOMATIC, 'beta_b': '40', 'Rprot1_1_partGPM': '1', 'Q_er_b': '-60'},
    'automatic-protection-with-glare-protection': {**AUTOMATIC, 'Rprot1_1_partGPM': '1', 'second_protection': 'present', 'Rprot2': '0.8'},
    'roof-window-at-40-degrees': ROOF,
    'at-30-degrees': {**ROOF, 'beta_b': '30'},
    'at-60-degrees': {**ROOF, 'beta_b': '60'},
    'towards-a-sunspace': SUNSPACE,
    'sunspace-warmer-than-the-group': {**SUNSPACE, 'b_therm_b': '-0.5'},
    'sunspace-under-a-cold-sky': {**SUNSPACE, 'beta_b': '40', 'Q_er_b': '-60'},
    'window-that-diffuses-light': {**SHUTTER, 'Tlid_sp': '0.2'},
    'window-without-area': {**SHUTTER, 'A_b': '0'},
    'refused-more-diffused-than-transmitted': {**SHUTTER, 'Tlid_sp': '0.6'},
    'refused-solar-factor-above-one': {**SHUTTER, 'Sw1_sp': '0.97'},
    'refused-ratio-above-one': {**CLOTH, 'Rprot1_partGPM': '1.2'},
    'refused-venetian-blind-in-a-roof': {**SLATS, 'beta_b': '45'},
    'refused-window-that-faces-down': {**SHUTTER, 'beta_b': '120'},
    'refused-reduction-without-a-buffer': {**SHUTTER, 'b_solaire_b': '0.5'},
    'refused-negative-area': {**SHUTTER, 'A_b': '-1'},
    'flat-window-without-heat-loss-over-a-dark-buffer': {
        **SHUTTER, 'beta_b': '0', 'other_side': 'buffer', 'b_solaire_b': '0', 'b_ecl_b': '0', 'Sw1_sp': '0', 'Sw2_sp': '0',
        **{k: '0' for k in ('U_sp_vert', 'U_sp_horiz', 'U_ap_vert', 'U_ap_horiz')}},
    'window-that-keeps-nothing-out': {
        **CLOTH, **{f'Sw{n}_{part}': v for part in ('sp', 'ap_dir', 'ap_dif', 'ap_ref') for n, v in ((1, '0.5'), (2, '0.25'), (3, '0.25'))},
        **{k: '1' for k in ('Tli_sp', 'Tli_ap_dir', 'Tld_ap_dif', 'Tld_ap_ref')}},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'at_slope(): beta < beta_1 -> beta <= beta_1': 'The two pieces meet here.',
    'at_slope(): beta < beta_2 -> beta <= beta_2': 'The two pieces meet here.',
}
