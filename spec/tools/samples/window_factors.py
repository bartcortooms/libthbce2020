from samples import pick

RAYS = ('dir', 'dif', 'ref')
LISTS = [f'Sw{p}_ap_{ray}_s' for ray in RAYS for p in (1, 2, 3)] + ['Tli_ap_dir_s', 'Tlid_ap_dir_s', 'Tld_ap_dif_s', 'Tld_ap_ref_s', 'Tlid_ap_ref_s']
# These do not depend on the height of the sun, only on the angle of the slats.
SLATS_ONLY = [name for name in LISTS if '_dir_' not in name]
HEIGHTS = ['0', '15', '30', '45', '60', '75']


def solar(rng):
    """The three parts of a solar factor. Together they stay below 1."""
    return [pick(rng, 0, 0.6, 2), pick(rng, 0, 0.2, 2), rng.choice(['0', pick(rng, 0, 0.15, 2)])]


def light(rng):
    whole = pick(rng, 0, 0.8, 2)
    return [whole, str(round(float(whole) * rng.choice([0, 0.25, 0.5, 1]), 4))]


def dark(rng):
    """Glazing that lets in less than 0.1."""
    return [pick(rng, 0, 0.04, 2), pick(rng, 0, 0.03, 2), pick(rng, 0, 0.02, 2)]


def blind(rng, end):
    """One set of 14 factors of a venetian blind."""
    values = {f'Sw{i + 1}_ap_{ray}{end}': v for ray in RAYS for i, v in enumerate(solar(rng))}
    direct, reflected = light(rng), light(rng)
    return {**values, f'Tli_ap_dir{end}': direct[0], f'Tlid_ap_dir{end}': direct[1], f'Tld_ap_dif{end}': pick(rng, 0, 0.8, 2),
            f'Tld_ap_ref{end}': reflected[0], f'Tlid_ap_ref{end}': reflected[1]}


def draw(rng):
    protection = rng.choice(['none', 'shutter', 'roller-blind', 'venetian-blind', 'venetian-blind', 'venetian-blind', 'venetian-blind'])
    slats = rng.choice(['follow-the-sun', 'fixed'])
    # The heights may come in any order.
    order = rng.sample(HEIGHTS, 6) if protection == 'venetian-blind' else []
    rows = [blind(rng, '_s') for _ in order]
    if slats == 'fixed':
        rows = [{**row, **{name: rows[0][name] for name in SLATS_ONLY}} for row in rows]
    calculation = rng.choice(['Th-B', 'Th-C', 'Th-C', 'Th-D'])
    default = 'given' if protection == 'venetian-blind' and calculation != 'Th-D' else rng.choice(['given', 'default', 'default'])
    parts = {'sp_c': solar(rng), 'sp_e': rng.choice([solar, solar, dark])(rng), 'ap_c': solar(rng), 'ap_e': solar(rng)}
    whole = light(rng)
    return {
        'calculation': calculation, 'protection': protection, 'slats': slats,
        'gamma_p_b': rng.choice(['0', '30', '75', '90', '-12', pick(rng, 75, 90, 1), pick(rng, 0, 75, 1), pick(rng, 0, 75, 1), pick(rng, 0, 75, 1)]),
        'bare_factors_c': default,
        **{f'Sw{i + 1}_{which}': v for which, three in parts.items() for i, v in enumerate(three)},
        'Tli_ap': whole[0], 'Tlid_ap': whole[1], 'gamma_s': order, **{name: [row[name] for row in rows] for name in LISTS},
        **blind(rng, '_90'), 'A_b': pick(rng, 0.2, 9, 1), 'Rouvmax_b': rng.choice(['0', '1', pick(rng, 0, 1, 2)]),
    }


def three(which, *values):
    return {f'Sw{i + 1}_{which}': v for i, v in enumerate(values)}


NO_LISTS = {'gamma_s': [], **{name: [] for name in LISTS}}
NO_VERTICAL = {name[:-2] + '_90': '0' for name in LISTS}
# Double glazing with a cloth blind inside. Its values under conditions c and e differ.
CLOTH = {
    'calculation': 'Th-C', 'protection': 'roller-blind', 'slats': 'fixed', 'gamma_p_b': '40', 'bare_factors_c': 'given',
    **three('sp_c', '0.42', '0.06', '0'), **three('sp_e', '0.45', '0.1', '0.02'),
    **three('ap_c', '0.08', '0.12', '0.06'), **three('ap_e', '0.09', '0.15', '0.08'), 'Tli_ap': '0.15', 'Tlid_ap': '0.1',
    **NO_LISTS, **NO_VERTICAL, 'A_b': '2', 'Rouvmax_b': '0.8',
}
DEFAULT = {**CLOTH, 'bare_factors_c': 'default'}
# A venetian blind outside. Fixed slats let more direct sunlight in when the sun is low.
FIXED = {
    **CLOTH, 'protection': 'venetian-blind', **three('ap_c', '0', '0', '0'), **three('ap_e', '0', '0', '0'), 'Tli_ap': '0', 'Tlid_ap': '0',
    'gamma_s': HEIGHTS,
    'Sw1_ap_dir_s': ['0.2', '0.12', '0.06', '0.05', '0.04', '0.03'], 'Sw2_ap_dir_s': ['0.03', '0.04', '0.05', '0.05', '0.04', '0.03'],
    'Sw3_ap_dir_s': ['0', '0.01', '0.01', '0.02', '0.02', '0.01'],
    'Tli_ap_dir_s': ['0.25', '0.16', '0.08', '0.07', '0.06', '0.04'], 'Tlid_ap_dir_s': ['0.05', '0.06', '0.08', '0.07', '0.06', '0.04'],
    **{name: [value] * 6 for name, value in zip(SLATS_ONLY, ('0.1', '0.04', '0.01', '0.14', '0.05', '0.015', '0.12', '0.18', '0.11'))},
    **dict(zip([name[:-2] + '_90' for name in LISTS],
               ('0.01', '0.02', '0', '0.015', '0.025', '0', '0.02', '0.03', '0.005', '0.02', '0.01', '0.025', '0.03', '0.02'))),
}
TRACKING = {
    **FIXED, 'slats': 'follow-the-sun',
    'Sw1_ap_dir_s': ['0.01', '0.02', '0.02', '0.03', '0.04', '0.06'], 'Tli_ap_dir_s': ['0.02', '0.03', '0.03', '0.04', '0.05', '0.08'],
    'Tlid_ap_dir_s': ['0.02', '0.03', '0.03', '0.04', '0.04', '0.06'],
    'Sw1_ap_dif_s': ['0.02', '0.04', '0.07', '0.1', '0.15', '0.22'], 'Sw1_ap_ref_s': ['0.03', '0.06', '0.1', '0.14', '0.18', '0.21'],
    'Tld_ap_dif_s': ['0.03', '0.05', '0.09', '0.12', '0.18', '0.26'], 'Tld_ap_ref_s': ['0.04', '0.08', '0.13', '0.18', '0.22', '0.25'],
    'Tlid_ap_ref_s': ['0.03', '0.06', '0.09', '0.11', '0.12', '0.12'],
}
BACKWARDS = {**TRACKING, 'gamma_p_b': '50', **{name: TRACKING[name][::-1] for name in ['gamma_s', *LISTS]}}

# The 14 factors of a blind in the order of LISTS, when everything comes through and the solar factors have three parts.
ALL_OF_IT = ['0.5', '0.25', '0.25'] * 3 + ['1', '0.5', '1', '1', '0.5']


def every_height(*values):
    """The same 14 factors at every height of the sun, and when it is vertical."""
    return {name: v for key, value in zip(LISTS, values) for name, v in ((key, [value] * 6), (key[:-2] + '_90', value))}


# Cases chosen for a reason. The name says which.
NAMED = {
    'roller-blind-in-th-c': CLOTH,
    'roller-blind-in-th-b': {**CLOTH, 'calculation': 'Th-B'},
    'roller-blind-in-th-d': {**CLOTH, 'calculation': 'Th-D'},
    'default-solar-factor': DEFAULT,
    'default-does-not-count-in-th-d': {**DEFAULT, 'calculation': 'Th-D'},
    'default-of-less-than-the-second-part': {**DEFAULT, **three('sp_e', '0.45', '0.16', '0.02')},
    'default-from-all-three-parts': {**DEFAULT, **three('sp_e', '0.4', '0.05', '0.02')},
    'default-of-exactly-zero': {**DEFAULT, **three('sp_e', '0.06', '0.03', '0.01')},
    'default-of-dark-glazing': {**DEFAULT, **three('sp_e', '0.05', '0.03', '0')},
    'default-of-a-window-without-sun': {**DEFAULT, **three('sp_e', '0', '0', '0')},
    'no-protection': {**CLOTH, 'protection': 'none', **three('ap_c', '0', '0', '0'), **three('ap_e', '0', '0', '0'), 'Tli_ap': '0', 'Tlid_ap': '0'},
    'fixed-slats-at-a-height-of-the-table': {**FIXED, 'gamma_p_b': '45'},
    'fixed-slats-between-two-heights': {**FIXED, 'gamma_p_b': '20'},
    'fixed-slats-halfway': {**FIXED, 'gamma_p_b': '7.5'},
    'fixed-slats-just-below-the-last-height': {**FIXED, 'gamma_p_b': '74'},
    'slats-that-follow-the-sun': {**TRACKING, 'gamma_p_b': '40'},
    'heights-in-another-order': BACKWARDS,
    'sun-on-the-horizon': {**TRACKING, 'gamma_p_b': '0'},
    'sun-behind-the-window': {**TRACKING, 'gamma_p_b': '90'},
    'sun-at-80-degrees': {**FIXED, 'gamma_p_b': '80'},
    'at-night': {**TRACKING, 'gamma_p_b': '-35'},
    'venetian-blind-in-th-d': {**TRACKING, 'calculation': 'Th-D'},
    'venetian-blind-in-th-d-with-a-default-that-does-not-count': {**TRACKING, 'calculation': 'Th-D', 'bare_factors_c': 'default'},
    'venetian-blind-in-th-d-without-lists': {**TRACKING, 'calculation': 'Th-D', **NO_LISTS},
    'fixed-window': {**CLOTH, 'Rouvmax_b': '0'},
    'refused-five-heights': {**FIXED, **{name: FIXED[name][:5] for name in ['gamma_s', *LISTS]}},
    'refused-height-given-twice': {**FIXED, 'gamma_s': ['0', '15', '30', '30', '60', '75']},
    'refused-other-heights': {**FIXED, 'gamma_s': ['0', '10', '20', '30', '40', '50']},
    'refused-fixed-slats-that-change': {**FIXED, 'Sw1_ap_dif_s': TRACKING['Sw1_ap_dif_s']},
    'refused-default-with-a-venetian-blind': {**FIXED, 'bare_factors_c': 'default'},
    'refused-solar-factor-above-one': {**CLOTH, **three('sp_c', '0.9', '0.2', '0')},
    'refused-more-diffused-than-transmitted': {**CLOTH, 'Tlid_ap': '0.2'},
    'refused-opening-larger-than-the-window': {**CLOTH, 'Rouvmax_b': '1.2'},
    'sun-straight-below': {**CLOTH, 'gamma_p_b': '-90'},
    'cloth-that-keeps-nothing-out': {
        **CLOTH, **{k: v for which in ('sp_c', 'sp_e', 'ap_c', 'ap_e') for k, v in three(which, '0.5', '0.25', '0.25').items()}, 'Tli_ap': '1'},
    'slats-that-keep-nothing-out': {**FIXED, **every_height(*ALL_OF_IT)},
    'slats-that-let-nothing-in': {**FIXED, **every_height(*['0'] * 14)},
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'domain: abs(sum_over(height, weight) - 1) < 1e-06 -> abs(sum_over(height, weight) - 1) <= 1e-06': 'The heights are fixed, so that the weights always add up to 1.',
}
