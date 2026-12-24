from samples import pick

TANKS = ['strat', 'stock']
NO_LOSS = {f'Pe_{t}_{z}': '0' for t in TANKS for z in range(1, 5)}


def draw(rng):
    strat, stock = rng.randint(2, 30) * 100, rng.randint(2, 60) * 100
    volumes = {'V_strat_1': str(round(0.335 * strat, 1)), 'V_strat_3': str(round(0.165 * strat, 1)), 'V_stock': str(stock / 4)}
    given = {**volumes, 'V_p': '0', 'theta_cw': pick(rng, 5, 20), 'Q_fou_strat': '0', 'Q_fou_stock': '0', 'Q_fou_app': '0', **NO_LOSS}
    for tank in TANKS:
        zones = [round(rng.uniform(10, 58), 1) for _ in range(4)]
        given |= {f'theta_{tank}_{z + 1}_before': str(t) for z, t in enumerate(zones if rng.random() < 0.3 else sorted(zones))}
    kind = rng.choice(['draw', 'draw', 'heat-pump', 'heat-pump', 'backup'])
    if kind == 'draw':
        given['V_p'] = pick(rng, 0, 0.99 * min(float(v) for v in volumes.values()), 0)
    elif kind == 'backup':
        given['Q_fou_app'] = pick(rng, 0, strat * 8, 0)
    else:
        given |= {'Q_fou_strat': pick(rng, 0, strat * 40, 0), 'Q_fou_stock': pick(rng, 0, stock * 40, 0)}
        given |= {name: pick(rng, -20, 150, 0) for name in NO_LOSS}
    return given


START = {'V_strat_1': '335', 'V_strat_3': '165', 'V_stock': '500', 'V_p': '0', 'theta_cw': '10', 'Q_fou_strat': '0', 'Q_fou_stock': '0', 'Q_fou_app': '0', **NO_LOSS,
         'theta_strat_1_before': '42', 'theta_strat_2_before': '48', 'theta_strat_3_before': '53', 'theta_strat_4_before': '55',
         'theta_stock_1_before': '14', 'theta_stock_2_before': '21', 'theta_stock_3_before': '33', 'theta_stock_4_before': '40'}
LOSS = {name: str(20 + 7 * n) for n, name in enumerate(NO_LOSS)}
# Cases chosen for a reason. The name says which.
NAMED = {
    'draw-of-a-whole-small-zone-at-the-bottom': {**START, 'V_strat_1': '165', 'V_strat_3': '335', 'V_p': '165'},
    'draw': {**START, 'V_p': '100'},
    'draw-of-a-whole-small-zone': {**START, 'V_p': '165'},
    'draw-of-nothing': START,
    'draw-that-brings-warm-water-under-cooler-water': {**START, 'V_p': '100', 'theta_stock_4_before': '54'},
    'heat-pump-with-losses': {**START, 'Q_fou_strat': '4000', 'Q_fou_stock': '9000', **LOSS},
    'heat-pump-that-mixes-the-lower-half': {**START, 'Q_fou_strat': '3000', 'Q_fou_stock': '6000'},
    'heat-pump-that-mixes-all-zones': {**START, 'Q_fou_strat': '12000', 'Q_fou_stock': '60000'},
    'losses-alone': {**START, **LOSS},
    'losses-that-cool-the-small-top-below-the-next': {**START, **LOSS, 'theta_strat_3_before': '55', 'Pe_strat_4': '400'},
    'backup': {**START, 'Q_fou_app': '300'},
    'backup-that-mixes-the-upper-zones': {**START, 'Q_fou_app': '1200'},
    'three-zones-that-mix-in-the-middle-and-above': {**START, 'theta_strat_2_before': '56', 'theta_strat_3_before': '50', 'theta_strat_4_before': '52'},
    'three-zones-that-mix-below': {**START, 'theta_strat_1_before': '54', 'theta_strat_2_before': '49', 'theta_strat_3_before': '47'},
    'two-pairs-that-mix-apart': {**START, 'theta_strat_1_before': '45', 'theta_strat_2_before': '41', 'theta_strat_3_before': '55', 'theta_strat_4_before': '50'},
    'refused-draw-larger-than-the-smallest-zone': {**START, 'V_p': '166'},
    'refused-draw-larger-than-a-zone-of-the-stock': {**START, 'V_p': '120', 'V_stock': '100'},
    'refused-draw-larger-than-the-first-zone': {**START, 'V_p': '160', 'V_strat_1': '150'},
    'refused-negative-draw': {**START, 'V_p': '-1'},
    'refused-draw-with-heat': {**START, 'V_p': '100', 'Q_fou_strat': '100'},
    'refused-draw-with-heat-for-the-stock': {**START, 'V_p': '100', 'Q_fou_stock': '100'},
    'refused-draw-with-backup': {**START, 'V_p': '100', 'Q_fou_app': '100'},
    'refused-backup-with-the-heat-pump': {**START, 'Q_fou_app': '100', 'Q_fou_strat': '100'},
    'refused-backup-with-the-heat-pump-for-the-stock': {**START, 'Q_fou_app': '100', 'Q_fou_stock': '100'},
    'refused-heater-that-cools': {**START, 'Q_fou_strat': '-1'},
    'refused-backup-that-cools': {**START, 'Q_fou_app': '-1'},
    'refused-stock-that-is-cooled': {**START, 'Q_fou_stock': '-1'},
    'refused-zone-without-water': {**START, 'V_strat_3': '0'},
}
# Limits at which no case can tell the two forms apart, and why.
AT_THE_LIMIT = {
    'domain: V_stock > 0 -> V_stock >= 0': 'A formula then divides by zero, which is refused too.',
    'domain: V_strat_1 > 0 -> V_strat_1 >= 0': 'A formula then divides by zero, which is refused too.',
    'domain: V_strat_3 > 0 -> V_strat_3 >= 0': 'A formula then divides by zero, which is refused too.',
}
