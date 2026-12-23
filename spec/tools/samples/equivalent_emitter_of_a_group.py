from samples import pick

CLASSES = ['A', 'B1', 'B2', 'B3', 'C']
CONVECTION = ['warm-air', 'radiant-on-wall', 'floor-or-stove', 'heated-wall-or-ceiling-panel', 'heated-ceiling-or-infrared']


def group(*emitters):
    """A group with these emitters."""
    return {name: [emitter[name] for emitter in emitters] for name in CONVECTOR}


def draw(rng):
    n = rng.choice([1, 1, 2, 2, 3]) if rng.random() < 0.97 else 0
    left, emitters = 100, []
    same = {'spatial_source': rng.choice(['class', 'class', 'justified', None]), 'temporal_source': rng.choice(['default', 'certified', 'tested', None]),
            'Id_detection_presence': rng.choice(['0', '1', None])}
    for i in range(n):
        area = left if i == n - 1 and rng.random() < 0.6 else rng.randint(0, left)
        left -= area
        appliance = rng.choice(['stove-or-insert', 'joule', 'other', 'other'])
        source = same['temporal_source'] or rng.choice(['default', 'certified', 'tested'])
        emitters.append({
            'Rat_s_ch': str(area / 100), 'Rat_t_ch': rng.choice(['1', '1', '0.5', '0.25', pick(rng, 0, 1, 2)]), 'appliance': appliance,
            'convection': rng.choice(CONVECTION), 'spatial_source': same['spatial_source'] or rng.choice(['class', 'justified']),
            'class_em': rng.choice(CLASSES), 'h_sp': rng.choice(['2.5', pick(rng, 2, 10), pick(rng, 4, 9)]), 'levels': rng.choice(['1', '2']),
            'delta_vs_own': pick(rng, -0.2, 1.5, 2), 'temporal_source': source, 'full_stop': rng.choice(['yes', 'no']),
            'stove_control': rng.choice(['room-thermostat', 'manual']),
            'delta_vt_own': pick(rng, 0.2 if appliance == 'joule' else 0.4, 1.5, 2) if source == 'certified' else pick(rng, 0, 1.2, 2),
            'Id_detection_presence': same['Id_detection_presence'] or rng.choice(['0', '1']), 'loses_behind': rng.choice(['yes', 'no']),
            'R_i': pick(rng, 0.1, 0.4, 2), 'U_e': pick(rng, 0.1, 0.5, 2)})
    return group(*emitters)


CONVECTOR = {
    'Rat_s_ch': '1', 'Rat_t_ch': '1', 'appliance': 'joule', 'convection': 'warm-air', 'spatial_source': 'class', 'class_em': 'C', 'h_sp': '2.5', 'levels': '1',
    'delta_vs_own': '0', 'temporal_source': 'default', 'full_stop': 'yes', 'stove_control': 'room-thermostat', 'delta_vt_own': '0',
    'Id_detection_presence': '0', 'loses_behind': 'no', 'R_i': '0', 'U_e': '0',
}
FLOOR = {**CONVECTOR, 'appliance': 'other', 'convection': 'floor-or-stove', 'class_em': 'A', 'full_stop': 'no', 'loses_behind': 'yes', 'R_i': '0.25', 'U_e': '0.2'}
RADIATOR = {**CONVECTOR, 'appliance': 'other', 'convection': 'radiant-on-wall', 'class_em': 'B3'}
AIR_UNIT = {**CONVECTOR, 'appliance': 'other', 'class_em': 'B2'}
TOWEL_RAIL = {**CONVECTOR, 'convection': 'radiant-on-wall', 'class_em': 'B3', 'temporal_source': 'certified', 'delta_vt_own': '0.3'}
STOVE = {**CONVECTOR, 'appliance': 'stove-or-insert', 'convection': 'floor-or-stove'}
HEIGHTS = {'below-4': '3.9', '4-to-6': '4', '6-to-8': '6', 'above-8': '8.1'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'electric-convector': group(CONVECTOR),
    'heated-floor-on-the-ground': group(FLOOR),
    'heated-floor-between-heated-rooms': group({**FLOOR, 'loses_behind': 'no'}),
    'hot-water-radiators': group(RADIATOR),
    'hot-water-radiators-with-a-certified-valve': group({**RADIATOR, 'temporal_source': 'certified', 'delta_vt_own': '0.6'}),
    'electric-heater-with-a-certified-thermostat': group({**CONVECTOR, 'temporal_source': 'certified', 'delta_vt_own': '0.25'}),
    'tested-value': group({**RADIATOR, 'temporal_source': 'tested', 'delta_vt_own': '0.3'}),
    'justified-variation-in-space': group({**AIR_UNIT, 'spatial_source': 'justified', 'delta_vs_own': '0.15'}),
    'convectors-and-a-towel-rail': group({**CONVECTOR, 'Rat_s_ch': '0.95'}, {**TOWEL_RAIL, 'Rat_s_ch': '0.05'}),
    'floor-downstairs-and-radiators-upstairs': group({**FLOOR, 'Rat_s_ch': '0.55'}, {**RADIATOR, 'Rat_s_ch': '0.45'}),
    # The table on p. 532 for zone H1: living room 40 m², bedrooms 50 m², bathroom 10 m².
    'air-unit-with-convectors': group({**AIR_UNIT, 'Rat_s_ch': '0.4'}, {**AIR_UNIT, 'Rat_s_ch': '0.5', 'Rat_t_ch': '0.4'},
                                      {**CONVECTOR, 'Rat_s_ch': '0.5', 'Rat_t_ch': '0.6'}, {**TOWEL_RAIL, 'Rat_s_ch': '0.1'}),
    # The tables on pp. 533 and 534 for the same areas.
    'stove-with-a-thermostat': group({**STOVE, 'Rat_s_ch': '0.4'}, {**STOVE, 'Rat_s_ch': '0.5', 'Rat_t_ch': '0.5'},
                                     {**CONVECTOR, 'Rat_s_ch': '0.5', 'Rat_t_ch': '0.5'}, {**TOWEL_RAIL, 'Rat_s_ch': '0.1'}),
    'stove-controlled-by-hand': group({**STOVE, 'stove_control': 'manual', 'Rat_s_ch': '0.4', 'Rat_t_ch': '0.5'}, {**STOVE, 'stove_control': 'manual', 'Rat_s_ch': '0.5', 'Rat_t_ch': '0.25'},
                                      {**CONVECTOR, 'Rat_s_ch': '0.4', 'Rat_t_ch': '0.5'}, {**CONVECTOR, 'Rat_s_ch': '0.5', 'Rat_t_ch': '0.75'}, {**TOWEL_RAIL, 'Rat_s_ch': '0.1'}),
    'stove-that-heats-two-storeys': group({**STOVE, 'levels': '2'}),
    'stove-with-values-of-its-own': group({**STOVE, 'spatial_source': 'justified', 'delta_vs_own': '0.3', 'temporal_source': 'certified', 'delta_vt_own': '0.8'}),
    # Values that a stove does not use may lie below the limits of the others.
    'stove-with-an-unused-certified-value-of-zero': group({**STOVE, 'temporal_source': 'certified', 'delta_vt_own': '0'}),
    'stove-with-an-unused-negative-tested-value': group({**STOVE, 'temporal_source': 'tested', 'delta_vt_own': '-0.5'}),
    'presence-detection-everywhere': group({**CONVECTOR, 'Id_detection_presence': '1'}),
    'presence-detection-in-part-of-the-rooms': group({**CONVECTOR, 'Rat_s_ch': '0.8', 'Id_detection_presence': '1'}, {**TOWEL_RAIL, 'Rat_s_ch': '0.2'}),
    'rooms-without-heating': group({**CONVECTOR, 'Rat_s_ch': '0.6'}, {**FLOOR, 'Rat_s_ch': '0.2'}),
    'one-emitter-with-a-share-of-zero': group(CONVECTOR, {**FLOOR, 'Rat_s_ch': '0'}),
    'only-emitters-with-a-share-of-zero': group({**FLOOR, 'Rat_t_ch': '0'}),
    'only-emitters-without-rooms': group({**FLOOR, 'Rat_s_ch': '0'}),
    'group-without-emitters': group(),
    'certified-value-on-the-limit-electric': group({**CONVECTOR, 'temporal_source': 'certified', 'delta_vt_own': '0.2'}),
    'certified-value-on-the-limit-other': group({**RADIATOR, 'temporal_source': 'certified', 'delta_vt_own': '0.4'}),
    'tested-value-of-zero': group({**RADIATOR, 'temporal_source': 'tested', 'delta_vt_own': '0'}),
    'shares-on-the-margin-for-rounding': group(CONVECTOR, {**FLOOR, 'Rat_s_ch': '0.000000001'}),
    'ceiling-of-exactly-8-metres': group({**CONVECTOR, 'class_em': 'B3', 'h_sp': '8'}),
    'floor-with-zero-resistance-to-the-room': group({**FLOOR, 'R_i': '0'}),
    # Tables 82 and 85, cell by cell.
    **{f'class-{c}-{band}'.lower(): group({**CONVECTOR, 'class_em': c, 'h_sp': h}) for c in CLASSES for band, h in HEIGHTS.items()},
    **{f'convection-{row}': group({**CONVECTOR, 'convection': row}) for row in CONVECTION[1:]},
    'control-without-a-full-stop': group({**CONVECTOR, 'full_stop': 'no'}),
    'refused-shares-above-one': group({**CONVECTOR, 'Rat_s_ch': '0.7'}, {**FLOOR, 'Rat_s_ch': '0.5'}),
    'refused-area-share-above-one': group({**CONVECTOR, 'Rat_s_ch': '1.2', 'Rat_t_ch': '0.5'}),
    'refused-negative-area-share': group({**CONVECTOR, 'Rat_s_ch': '-0.1'}),
    'refused-energy-share-above-one': group({**CONVECTOR, 'Rat_s_ch': '0.5', 'Rat_t_ch': '1.2'}),
    'refused-negative-energy-share': group({**CONVECTOR, 'Rat_t_ch': '-0.1'}),
    'refused-ceiling-of-zero': group({**CONVECTOR, 'h_sp': '0'}),
    'refused-half-a-presence-detector': group({**CONVECTOR, 'Id_detection_presence': '0.5'}),
    'refused-certified-value-electric': group({**CONVECTOR, 'temporal_source': 'certified', 'delta_vt_own': '0.19'}),
    'refused-certified-value-other': group({**RADIATOR, 'temporal_source': 'certified', 'delta_vt_own': '0.3'}),
    'refused-negative-tested-value': group({**RADIATOR, 'temporal_source': 'tested', 'delta_vt_own': '-0.1'}),
    'refused-negative-resistance': group({**FLOOR, 'R_i': '-0.1'}),
    'refused-negative-transmittance': group({**FLOOR, 'U_e': '-0.1'}),
    'refused-floor-that-loses-everything': group({**FLOOR, 'R_i': '0.5', 'U_e': '2'}),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {}
