"""The emission factors and the weights here are invented. The Annexe prints neither."""
from random import Random

from samples import pick

USES = ['ch', 'fr', 'ecs', 'ecl', 'auxvent', 'auxdist', 'deplacement', 'mobilier']
FLAT = [1] * 50
FALLING = [f'{1 - a / 125:.3f}' for a in range(1, 51)]


def building(amounts, weights=FALLING, area=100, lump=0, lump_factor=0.07):
    """amounts: use, kWh/m² and kg/kWh of each."""
    return {
        'SREF': str(area), 'poste': [a[0] for a in amounts], 'O_Cef_imp': [str(a[1]) for a in amounts], 'DE': [str(a[2]) for a in amounts],
        'Cef_fr_elec_refroidissement_bat': str(lump), 'DE_fr_elec': str(lump_factor), 'f_CO2': [str(w) for w in weights],
    }


def draw(rng):
    amounts = [(rng.choice(USES), pick(rng, 0, 40), pick(rng, 0, 0.4, 3)) for _ in range(rng.randint(0, 8))]
    weights = rng.choice([FLAT, FALLING, [pick(rng, 0, 1, 2) for _ in range(50)]])
    return building(amounts, weights, rng.randint(30, 900), rng.choice([0, pick(rng, 0, 5, 2)]), pick(rng, 0, 0.4, 3))


HOUSE = [('ch', 20, 0.08), ('ecs', 12, 0.06), ('ecl', 1.5, 0.07), ('auxvent', 2, 0.065), ('mobilier', 25, 0.065)]

# Cases chosen for a reason. The name says which.
NAMED = {
    'electric-house': building(HOUSE),
    'the-same-with-equal-weights': building(HOUSE, FLAT),
    'the-same-energy-per-square-metre-in-a-house-of-200-square-metres': building(HOUSE, area=200),
    'the-same-with-a-lump-sum-for-cooling': building(HOUSE, lump=2.4),
    'one-kilowatt-hour-with-one-kilogram': building([('ch', 1, 1)]),
    'only-the-first-year-weighs': building([('ch', 1, 1)], [1] + [0] * 49),
    'only-the-last-year-weighs': building([('ch', 1, 1)], [0] * 49 + [1]),
    'only-plug-loads': building([('mobilier', 25, 0.065)]),
    'only-a-lump-sum': building([], lump=1),
    'nothing-used': building([]),
    'gas-and-electricity-for-the-same-use': building([('ch', 30, 0.25), ('ch', 0.5, 0.08)]),
    'an-amount-of-zero': building([('fr', 0, 0.07), *HOUSE]),
    'refused-no-area': building(HOUSE, area=0),
    'refused-negative-import': building([('ch', -1, 0.08)]),
    'refused-negative-lump-sum': building(HOUSE, lump=-1),
    'refused-49-years': building(HOUSE, FLAT[1:]),
    'refused-51-years-with-year-0': building(HOUSE, [1, *FALLING]),
}

RANDOM = Random('greenhouse-gas-of-energy')
NAMED.update({f'random-{n}': draw(RANDOM) for n in range(1, 74)})
# Every name says that the factors are invented, so that nobody takes them for official ones.
NAMED = {f'{name}-with-invented-factors': given for name, given in NAMED.items()}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {'domain: SREF > 0 -> SREF >= 0': 'Refused either way: the equations divide by it.'}
