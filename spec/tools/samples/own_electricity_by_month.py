def month(hours, fuel=(), area=100):
    """hours: solar made, solar used, cogeneration made, cogeneration used."""
    names = ('E_elec_prod_PV', 'E_elec_prod_PV_AC', 'E_elec_prod_coge', 'E_elec_prod_coge_AC')
    return {'SREF': str(area), 'Cef_tot_comb': [str(q) for q in fuel], **{name: [str(h[i]) for h in hours] for i, name in enumerate(names)}}


def draw(rng):
    solar, coge = rng.random() < 0.5, rng.random() < 0.7
    all_used, no_electricity = rng.random() < 0.3, rng.random() < 0.2
    hours = []
    for _ in range(rng.randint(0, 8)):
        pv, cg = rng.randint(0, 5000) * solar, rng.randint(0, 3000) * coge * (not no_electricity)
        hours.append((pv, pv, cg, cg) if all_used else (pv, rng.choice((0, pv, rng.randint(0, pv))), cg, rng.choice((0, cg, rng.randint(0, cg)))))
    return month(hours, [rng.randint(0, 20000) for _ in range(rng.randint(0, 2))] if coge else [], rng.choice((80, 100, 137.5, 2500)))


NAMED = {
    'solar-panels-in-may': month([(90000, 36000, 0, 0), (110000, 30000, 0, 0)]),
    'cogeneration-in-january': month([(0, 0, 60000, 48000), (0, 0, 20000, 20000)], (300000, 50000)),
    'both-sources': month([(80000, 20000, 40000, 30000)], (200000,), 150),
    'nothing-made': month([(0, 0, 0, 0)]),
    'no-hours': month([]),
    'solar-makes-nothing-in-december': month([(0, 0, 5000, 5000)], (24000,)),
    'fuel-but-no-electricity': month([(0, 0, 0, 0)], (24000,)),
    'cogeneration-switched-off': month([(4000, 1000, 0, 0)], (0,)),
    'nothing-used-on-site': month([(5000, 0, 3000, 0)], (12000,)),
    'refused-more-used-than-made': month([(1000, 1001, 0, 0)]),
    'refused-more-used-than-cogenerated': month([(0, 0, 1000, 1001)]),
    'refused-negative-self-use': month([(1000, -1, 0, 0)]),
    'refused-negative-self-use-of-cogeneration': month([(0, 0, 1000, -1)]),
    'refused-negative-fuel': month([(0, 0, 1000, 0)], (-1,)),
    'refused-no-area': month([(1000, 0, 0, 0)], area=0),
}

# A wrong comparison that changes no result.
AT_THE_LIMIT = {
    'domain: SREF > 0 -> SREF >= 0': 'Refused either way: the results are divided by the area.',
}
