from samples import pick

CLASSES = ['A', 'B', 'C']
CONVECTION = ['cold-air', 'cold-beam', 'cooled-ceiling', 'cooled-wall', 'cooled-floor']


def group(*emitters):
    """A group with these emitters."""
    return {name: [emitter[name] for emitter in emitters] for name in AIR_UNIT}


def draw(rng):
    n = rng.choice([1, 1, 2, 2, 3]) if rng.random() < 0.97 else 0
    left, emitters = 100, []
    same = {'spatial_source': rng.choice(['class', 'class', 'justified', None]), 'temporal_source': rng.choice(['default', 'certified', 'tested', None])}
    for i in range(n):
        area = left if i == n - 1 and rng.random() < 0.6 else rng.randint(0, left)
        left -= area
        source = same['temporal_source'] or rng.choice(['default', 'certified', 'tested'])
        emitters.append({
            'Rat_s_fr': str(area / 100), 'Rat_t_fr': rng.choice(['1', '1', '0.5', '0.25', pick(rng, 0, 1, 2)]), 'convection': rng.choice(CONVECTION),
            'spatial_source': same['spatial_source'] or rng.choice(['class', 'justified']), 'class_em': rng.choice(CLASSES),
            'h_sp': rng.choice(['2.5', pick(rng, 2, 10), pick(rng, 4, 9)]), 'delta_vs_own': pick(rng, -0.5, 1.5, 2), 'temporal_source': source,
            'full_stop': rng.choice(['yes', 'no']), 'delta_vt_own': pick(rng, -1.5, -0.4, 2) if source == 'certified' else pick(rng, -1.2, 0, 2)})
    return group(*emitters)


AIR_UNIT = {
    'Rat_s_fr': '1', 'Rat_t_fr': '1', 'convection': 'cold-air', 'spatial_source': 'class', 'class_em': 'B', 'h_sp': '2.5', 'delta_vs_own': '0',
    'temporal_source': 'default', 'full_stop': 'yes', 'delta_vt_own': '0',
}
FLOOR = {**AIR_UNIT, 'convection': 'cooled-floor', 'class_em': 'A', 'full_stop': 'no'}
CEILING = {**AIR_UNIT, 'convection': 'cooled-ceiling', 'class_em': 'C'}
HEIGHTS = {'below-4': '3.9', '4-to-6': '4', '6-to-8': '6', 'above-8': '8.1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'air-conditioner': group(AIR_UNIT),
    'cooled-floor': group(FLOOR),
    'cooled-ceiling': group(CEILING),
    'air-conditioner-with-a-certified-control': group({**AIR_UNIT, 'temporal_source': 'certified', 'delta_vt_own': '-0.6'}),
    'tested-value': group({**AIR_UNIT, 'temporal_source': 'tested', 'delta_vt_own': '-0.3'}),
    'justified-variation-in-space': group({**AIR_UNIT, 'spatial_source': 'justified', 'delta_vs_own': '0.15'}),
    'justified-variation-that-lowers-the-setpoint': group({**AIR_UNIT, 'spatial_source': 'justified', 'delta_vs_own': '-0.2'}),
    'cooled-floor-downstairs-and-air-upstairs': group({**FLOOR, 'Rat_s_fr': '0.55'}, {**AIR_UNIT, 'Rat_s_fr': '0.45'}),
    'cooled-floor-helped-by-air-in-the-same-rooms': group({**FLOOR, 'Rat_t_fr': '0.7'}, {**AIR_UNIT, 'Rat_t_fr': '0.3'}),
    'air-conditioner-in-the-living-room-only': group({**AIR_UNIT, 'Rat_s_fr': '0.4'}),
    'part-cooled-by-floor-and-air-in-a-high-hall': group({**FLOOR, 'Rat_s_fr': '0.6', 'h_sp': '6.5'}, {**AIR_UNIT, 'Rat_s_fr': '0.2'}),
    'air-conditioner-and-an-emitter-that-only-heats': group(AIR_UNIT, {**FLOOR, 'Rat_s_fr': '0'}),
    'only-emitters-with-a-share-of-zero': group({**FLOOR, 'Rat_t_fr': '0'}),
    'only-emitters-that-only-heat': group({**FLOOR, 'Rat_s_fr': '0'}),
    'group-without-emitters': group(),
    'certified-value-on-the-limit': group({**AIR_UNIT, 'temporal_source': 'certified', 'delta_vt_own': '-0.4'}),
    'tested-value-of-zero': group({**AIR_UNIT, 'temporal_source': 'tested', 'delta_vt_own': '0'}),
    'shares-on-the-margin-for-rounding': group(AIR_UNIT, {**FLOOR, 'Rat_s_fr': '0.000000001'}),
    'ceiling-of-exactly-8-metres': group({**AIR_UNIT, 'h_sp': '8'}),
    # Tables 84 and 86, cell by cell.
    **{f'class-{c}-{band}'.lower(): group({**AIR_UNIT, 'class_em': c, 'h_sp': h}) for c in CLASSES for band, h in HEIGHTS.items()},
    **{f'convection-{row}': group({**AIR_UNIT, 'convection': row}) for row in CONVECTION[1:]},
    'control-without-a-full-stop': group({**AIR_UNIT, 'full_stop': 'no'}),
    'refused-shares-above-one': group({**AIR_UNIT, 'Rat_s_fr': '0.7'}, {**FLOOR, 'Rat_s_fr': '0.5'}),
    'refused-area-share-above-one': group({**AIR_UNIT, 'Rat_s_fr': '1.2', 'Rat_t_fr': '0.5'}),
    'refused-negative-area-share': group({**AIR_UNIT, 'Rat_s_fr': '-0.1'}),
    'refused-energy-share-above-one': group({**AIR_UNIT, 'Rat_s_fr': '0.5', 'Rat_t_fr': '1.2'}),
    'refused-negative-energy-share': group({**AIR_UNIT, 'Rat_t_fr': '-0.1'}),
    'refused-ceiling-of-zero': group({**AIR_UNIT, 'h_sp': '0'}),
    'refused-certified-value-too-near-to-zero': group({**AIR_UNIT, 'temporal_source': 'certified', 'delta_vt_own': '-0.3'}),
    'refused-certified-value-with-the-sign-of-heating': group({**AIR_UNIT, 'temporal_source': 'certified', 'delta_vt_own': '0.6'}),
    'refused-tested-value-with-the-sign-of-heating': group({**AIR_UNIT, 'temporal_source': 'tested', 'delta_vt_own': '0.1'}),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {}
