from samples import pick


def hour(flow='0.04', water='0.00016', people='0.11', other=0, V=250, rho_int='1.2', omega_i_fin='0.006'):
    """One hour of one group: by default a house with two adults at rest in winter."""
    return {'sum_Qma': str(flow), 'sum_omega_Qma': str(water), 'w_int_occ': str(people), 'w_int': str(other), 'V': str(V), 'rho_int': str(rho_int),
            'omega_i_fin': str(omega_i_fin)}


def draw(rng):
    flow = 0 if rng.random() < 0.15 else pick(rng, 0.001, 0.5, 3)
    water = 0 if flow == 0 else round(float(flow) * float(pick(rng, -0.002, 0.02, 4)), 7)
    return hour(flow, f'{water:.7f}', pick(rng, 0, 0.5, 2), rng.choice(['0', pick(rng, 0, 1, 2)]), pick(rng, 20, 1000, 0), pick(rng, 1.1, 1.3, 2),
                pick(rng, -0.002, 0.02, 4))


# Cases chosen for a reason. The name says which.
NAMED = {
    'house-in-winter': hour(),
    'house-that-is-empty': hour(people=0),
    'house-with-open-windows': hour('0.6', '0.006', omega_i_fin='0.011'),
    'office-with-other-moisture': hour('0.2', '0.001', '1.2', '0.3', 600),
    'only-other-moisture': hour(people=0, other='0.3'),
    'nothing-changes': hour('0.04', '0.00024', 0),
    'air-that-dries': hour('0.04', '0.00008', 0, omega_i_fin='0.012'),
    'no-air-enters': hour(0, 0),
    'no-air-and-nobody': hour(0, 0, 0),
    'very-little-air': hour('0.000001', '0.000000004'),
    'air-below-0-outside': hour('0.04', '-0.000008', 0, omega_i_fin='-0.0001'),
    'first-hour-with-outdoor-air': hour(omega_i_fin='0.004'),
    'refused-negative-flow': hour('-0.04'),
    'refused-water-without-air': hour(0, '0.0001'),
    'refused-negative-moisture-of-people': hour(people='-0.1'),
    'refused-negative-other-moisture': hour(other='-0.1'),
    'refused-no-volume': hour(V=0),
    'refused-no-density': hour(rho_int=0),
}
