from samples import pick

SYSTEM = {'q_m_spec_ZN': '0.05', 'omega_ZN': '0.009', 'q_m_spec_souffle': '0.12', 'omega_air_souffle': '0.0082'}


def room(*systems, **changed):
    """One hour of one group, with a list of what differs from SYSTEM for each unit that serves it."""
    given = {'sum_Qma': '0.08', 'sum_omega_Qma': '0.0007', **{name: [str({**SYSTEM, **system}[name]) for system in systems] for name in SYSTEM}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    systems = [{'q_m_spec_ZN': rng.choice(['0', pick(rng, 0, 2)]), 'omega_ZN': pick(rng, 0.001, 0.018, 4), 'q_m_spec_souffle': rng.choice(['0', pick(rng, 0, 4), pick(rng, 0, 4)]), 'omega_air_souffle': pick(rng, 0.001, 0.018, 4)} for _ in range(rng.choice([1, 1, 2, 3]))]
    first = sum(float(system['q_m_spec_ZN']) for system in systems)
    return room(*systems, sum_Qma=round(first + rng.choice([0, 0.02, rng.random()]), 4), sum_omega_Qma=pick(rng, 0, 0.03, 4))


SAME = {'q_m_spec_souffle': '0.05', 'omega_air_souffle': '0.009'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'more-and-drier-air': room({}),
    'two-units': room({'q_m_spec_ZN': '0.03'}, {'q_m_spec_ZN': '0.02', 'q_m_spec_souffle': '0.06', 'omega_air_souffle': '0.0075'}),
    'no-second-calculation': room(SAME),
    'only-air-of-the-unit': room({}, sum_Qma='0.05', sum_omega_Qma='0.00045'),
    'no-air-in-the-first-calculation': room({'q_m_spec_ZN': '0'}, sum_Qma='0', sum_omega_Qma='0'),
    'less-air': room({'q_m_spec_souffle': '0.02'}),
    'slightly-negative-humidity-outdoors': room({'omega_ZN': '-0.0001'}, sum_omega_Qma='-0.000008'),
    'refused-no-unit': room(),
    'refused-negative-first-air': room({'q_m_spec_ZN': '-0.01'}),
    'refused-negative-air': room({'q_m_spec_souffle': '-0.01'}),
    'refused-less-air-than-the-unit-blows': room({}, sum_Qma='0.04'),
}
