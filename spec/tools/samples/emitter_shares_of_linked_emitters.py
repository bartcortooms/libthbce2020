from samples import pick

ZONES = ['H1a', 'H1b', 'H1c', 'H2a', 'H2b', 'H2c', 'H2d', 'H3']
WAYS = ['base-and-backup', 'backup-for-cold-weather', 'alternating']


def draw(rng):
    way, needed = rng.choice([*WAYS[:2], *WAYS]), rng.randint(1000, 6000)
    lowest = 51 if way == WAYS[1] else 31
    return pair(way, rng.choice(['warm-air', 'fan-coil-with-electric-coil', 'other', 'other']), rng.choice([*ZONES, 'H3', 'H3', 'H3']),
                str(needed * rng.randint(lowest, 115) // 100), str(needed))


def pair(fonctionnement='base-and-backup', systeme_1='other', zone_climatique='H1a', P_syst_1='1400', P_requise='2000'):
    return {'fonctionnement': fonctionnement, 'systeme_1': systeme_1, 'zone_climatique': zone_climatique, 'P_syst_1': P_syst_1, 'P_requise': P_requise}


COLD, SWAP = WAYS[1:]
# Cases chosen for a reason. The name says which. The needed power of 2000 W is easy: 1400 W is a ratio of 0.7.
NAMED = {
    **{f'base-{watt}-W-of-2000-W-in-{zone}': pair(P_syst_1=str(watt), zone_climatique=zone) for zone in ('H1a', 'H3') for watt in (1800, 1400, 1000, 650)},
    **{f'cold-weather-{watt}-W-of-2000-W-in-{zone}': pair(COLD, P_syst_1=str(watt), zone_climatique=zone) for zone in ('H2b', 'H3') for watt in (1800, 1400, 1050)},
    'alternating': pair(SWAP),
    'alternating-in-H3': pair(SWAP, zone_climatique='H3'),
    'alternating-with-warm-air': pair(SWAP, 'warm-air'),
    'alternating-with-little-power': pair(SWAP, P_syst_1='0'),
    'zone-H2d-is-not-H3': pair(zone_climatique='H2d'),
    'warm-air-with-help-in-cold-weather': pair(COLD, 'warm-air'),
    'fan-coil-with-electric-coil': pair(COLD, 'fan-coil-with-electric-coil'),
    'fan-coil-as-a-base': pair('base-and-backup', 'fan-coil-with-electric-coil'),
    'warm-air-below-half': pair(COLD, 'warm-air', P_syst_1='800'),
    'halfway-0.8': pair(P_syst_1='1600'),
    'halfway-0.6': pair(P_syst_1='1200'),
    'halfway-0.4': pair(P_syst_1='800'),
    'just-above-0.8': pair(P_syst_1='1601'),
    'just-above-0.6': pair(P_syst_1='1201'),
    'just-above-0.4': pair(P_syst_1='801'),
    'halfway-0.6-in-cold-weather': pair(COLD, zone_climatique='H3', P_syst_1='1200'),
    'more-power-than-needed': pair(P_syst_1='2600'),
    'lowest-base': pair(P_syst_1='600'),
    'lowest-with-help-in-cold-weather': pair(COLD, P_syst_1='1000'),
    'refused-too-little-for-a-base': pair(P_syst_1='599'),
    'refused-too-little-with-help-in-cold-weather': pair(COLD, P_syst_1='999'),
    'refused-negative-power': pair(SWAP, P_syst_1='-1'),
    'refused-no-need': pair(SWAP, P_requise='0'),
}

AT_THE_LIMIT = {
    'domain: P_requise > 0 -> P_requise >= 0': 'The ratio divides by it, so 0 gives no result either way.',
}
