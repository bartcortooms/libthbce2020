from samples import pick


def draw(rng):
    zone = rng.randint(4, 40) * 100
    came = rng.choice([0, zone]) if rng.random() < 0.3 else rng.randint(1, 3 * zone)
    stays, through = min(zone, came), max(0, came - zone)
    old, new = float(pick(rng, 8, 32)), float(pick(rng, 24, 38))
    heat = 1.163 * ((zone - stays) * (old + 1 - 6) + stays * (old - 6) + (stays + through) * (new - 6))
    return {'Q_cuve': '0' if rng.random() < 0.15 else str(int(heat * rng.uniform(0, 1))), 'V_PR': str(zone - stays), 'V_PS': str(stays), 'V_NR': str(stays), 'V_NS': str(through),
            'theta_PR': str(round(old + 1, 1)), 'theta_PS': str(old), 'theta_NR': str(new), 'theta_NS': str(new), 'theta_EGdec': str(new), 'theta_EGmin': '6', 'theta_amb': pick(rng, 5, 26),
            'V_ech': str(zone), 'V_dec': rng.choice(['0', '500', '900', '1500']), 'S_ech': rng.choice(['2', '5', '10', '20', '40'])}


# Invented numbers. In the order in which they are asked, the parts have 3489, 16747.2, 0 and 9071.4 Wh above 6 °C here.
HOUR = {'Q_cuve': '3000', 'V_PR': '900', 'V_PS': '300', 'V_NR': '300', 'V_NS': '0', 'theta_PR': '22', 'theta_PS': '16', 'theta_NR': '32', 'theta_NS': '32', 'theta_EGdec': '32',
        'theta_EGmin': '6', 'theta_amb': '20', 'V_ech': '1200', 'V_dec': '900', 'S_ech': '20'}
FULL = {**HOUR, 'V_PR': '0', 'V_PS': '1200', 'V_NR': '1200', 'V_NS': '400'}
# Cases chosen for a reason. The name says which.
NAMED = {
    'heat-from-the-old-water-that-leaves': HOUR,
    'all-that-the-old-water-that-leaves-has': {**HOUR, 'Q_cuve': '3489'},
    'heat-from-the-old-water-that-stays-too': {**HOUR, 'Q_cuve': '9000'},
    'heat-from-new-water-that-stays': {**HOUR, 'Q_cuve': '22000'},
    'all-heat-there-is': {**HOUR, 'Q_cuve': '29307.6'},
    'more-water-than-the-zone-holds': {**FULL, 'Q_cuve': '12000'},
    'heat-from-new-water-that-leaves': {**FULL, 'Q_cuve': '20000'},
    'heat-from-all-new-water': {**FULL, 'Q_cuve': '40000'},
    'no-heat-taken': {**HOUR, 'Q_cuve': '0'},
    'no-waste-water': {**HOUR, 'V_PR': '1200', 'V_PS': '0', 'V_NR': '0'},
    'no-waste-water-and-no-heat': {**HOUR, 'V_PR': '1200', 'V_PS': '0', 'V_NR': '0', 'Q_cuve': '0'},
    'without-a-settling-zone': {**HOUR, 'V_dec': '0'},
    'old-water-below-the-limit': {**HOUR, 'theta_PS': '4'},
    'old-water-exactly-at-the-limit': {**HOUR, 'theta_PS': '6'},
    'cold-old-water-that-new-water-warms': {**HOUR, 'theta_PS': '3', 'theta_PR': '5'},
    'cold-new-water-that-nobody-warms': {**HOUR, 'theta_NR': '4', 'theta_NS': '4'},
    'all-water-below-the-limit': {**HOUR, 'Q_cuve': '0', 'theta_PS': '3', 'theta_PR': '4', 'theta_NR': '5', 'theta_NS': '5', 'theta_amb': '1'},
    'cold-water-without-any-that-leaves': {**HOUR, 'Q_cuve': '0', 'V_PR': '1200', 'V_PS': '0', 'V_NR': '0', 'theta_PS': '4', 'theta_PR': '4', 'theta_amb': '1'},
    'all-heat-of-water-with-a-cold-part': {**HOUR, 'V_PR': '692', 'V_PS': '508', 'V_NR': '508', 'theta_PR': '6', 'theta_PS': '5.9', 'theta_NR': '7.6', 'theta_NS': '7.6', 'Q_cuve': '886.2060'},
    'refused-a-zone-that-is-not-full': {**HOUR, 'V_PR': '890'},
    'a-vat-in-warm-air': {**HOUR, 'theta_amb': '34'},
    'the-smallest-settling-zone': {**HOUR, 'V_dec': '7.31'},
    'the-greatest-loss-of-the-exchanger-zone': {**HOUR, 'S_ech': '872.25'},
    'a-vat-without-exchangers': {**HOUR, 'S_ech': '0', 'Q_cuve': '0'},
    'refused-a-settling-zone-that-is-too-small': {**HOUR, 'V_dec': '7.3'},
    'refused-a-loss-that-is-too-great': {**HOUR, 'S_ech': '873'},
    'refused-a-zone-without-volume': {**HOUR, 'V_ech': '0', 'S_ech': '0'},
    'refused-negative-heat': {**HOUR, 'Q_cuve': '-1'},
    'refused-negative-volume': {**HOUR, 'V_PR': '-1'},
    'refused-negative-volume-that-leaves': {**HOUR, 'V_PS': '-1'},
    'refused-negative-new-volume': {**HOUR, 'V_NR': '-1'},
    'refused-negative-new-volume-that-leaves': {**HOUR, 'V_NS': '-1'},
    'refused-negative-settling-zone': {**HOUR, 'V_dec': '-1'},
    'refused-negative-area': {**HOUR, 'S_ech': '-1'},
}
