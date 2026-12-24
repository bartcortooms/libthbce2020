from samples import pick

USES = [str(number) for number in range(3, 29)]


def home(base=105, peak=180, supply=None, **changed):
    """One hour of a home. Without `supply` as much air is blown in as is drawn out."""
    supply_base, supply_peak = supply or (base, peak)
    given = {'Usage_number': '1', 'SREF_gr': '120', 'I_vent': '1', 'Dugd_projet': 14, 'q_spec_rep_conv_pointe': peak, 'q_spec_rep_conv_base': base,
             'q_spec_souffle_conv_pointe': supply_peak, 'q_spec_souffle_conv_base': supply_base, **changed}
    return {name: str(value) for name, value in given.items()}


def other(use, area, I_vent=1, **changed):
    return home(0, 0, Usage_number=use, SREF_gr=area, I_vent=I_vent, **changed)


def draw(rng):
    if rng.random() < 0.4:
        base, supply = pick(rng, 20, 200, 0), pick(rng, 0, 200, 0)
        return home(float(base), float(base) + float(pick(rng, 0, 100, 0)), (float(supply), float(supply) + float(pick(rng, 0, 100, 0))),
                    Usage_number=rng.choice(['1', '2']), SREF_gr=pick(rng, 20, 200), I_vent=rng.choice(['0', '1', '0.5']))
    return other(rng.choice(USES), pick(rng, 5, 60) if rng.random() < 0.3 else pick(rng, 60, 2000), rng.choice(['0', '0', '1', '1', pick(rng, 0.1, 0.9)]))


# Cases chosen for a reason. The name says which.
NAMED = {
    'house': home(),
    'house-in-an-empty-hour': home(I_vent=0),
    'flats': home(90, 150, Usage_number=2, SREF_gr=65),
    'home-group-with-more-supply': home(30, 30, (60, 90)),
    'home-without-air': home(0, 0),
    'house-where-the-high-flow-is-the-lower': home(100, 80),
    'office-with-people': other(3, 200),
    'office-without-people': other(3, 200, 0),
    'office-at-the-floor-of-60': other(3, '142', 0),
    'small-office-with-people': other(3, 10),
    'small-office-without-people': other(3, 10, 0),
    'shop-partly-occupied': other(17, 300, '0.4'),
    'other-use-that-ignores-the-flows-of-a-home': other(4, 300, q_spec_rep_conv_pointe=500, q_spec_rep_conv_base=400,
                                                       q_spec_souffle_conv_pointe=300, q_spec_souffle_conv_base=200),
    **{f'use-{use}-with-people': other(use, 1000) for use in USES},
    **{f'use-{use}-without-people': other(use, 1000, 0) for use in USES},
    'refused-no-area': other(3, 0),
    'refused-indicator-above-1': other(3, 100, '1.5'),
    'refused-negative-indicator': other(3, 100, '-0.5'),
    'no-hours-of-the-installed-devices': home(Dugd_projet=0),
    'all-hours-of-the-installed-devices': home(Dugd_projet=168),
    'refused-negative-hours-at-the-high-flow': home(Dugd_projet=-1),
    'refused-more-hours-than-a-week-has': home(Dugd_projet=169),
    'refused-negative-extraction': home(-90, 150, (90, 150)),
    'refused-negative-high-extraction': home(90, -150, (90, 150)),
    'refused-negative-supply': home(90, 150, (-90, 150)),
    'refused-negative-high-supply': home(90, 150, (90, -150)),
}
