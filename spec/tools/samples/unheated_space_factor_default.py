from samples import pick

SPACES = ['garage', 'storeroom', 'veranda', 'attic', 'corridor-closed', 'corridor-open', 'corridor-smoke-vent', 'hall-doors-stay-open', 'hall-doors-close', 'other', 'strongly-ventilated']


def draw(rng):
    outer = pick(rng, 5, 120)
    ratio = rng.choice([rng.uniform(0.05, 4), rng.uniform(0.05, 4), rng.uniform(4, 70)])
    return {'A_iu': str(round(float(outer) * ratio, 1)), 'A_ue': outer, 'iu_insulated': rng.choice(['yes', 'no']), 'ue_insulated': rng.choice(['yes', 'no']),
            'air': rng.choice(['flow', 'type']), 'Q_ue': str(round(float(outer) * rng.uniform(0, 25), 0)), 'space': rng.choice([*SPACES, 'attic', 'attic']),
            'A_o': rng.choice(['0', pick(rng, 0, 0.6, 2), pick(rng, 0, 0.05, 3)]), 'A_c': pick(rng, 30, 120)}


# The garage of a house: 60 m² of bare outer wall and roof, and an insulated wall of 15 m² to the house.
GARAGE = {'A_iu': '15', 'A_ue': '60', 'iu_insulated': 'yes', 'ue_insulated': 'no', 'air': 'type', 'Q_ue': '0', 'space': 'garage', 'A_o': '0', 'A_c': '1'}
# An attic above an insulated ceiling of 80 m², with a bare roof of 100 m².
ATTIC = {**GARAGE, 'A_iu': '80', 'A_ue': '100', 'space': 'attic', 'A_o': '0.1', 'A_c': '80'}
FLOW = {**GARAGE, 'air': 'flow', 'A_ue': '34', 'A_iu': '34'}

# One case for each cell of the four tables: a row at its upper limit, a column by the flow that gives its head. With 34 m², 100 m³/h is 1 W/(m²K).
ROWS = ['0.25', '0.5', '0.75', '1', '1.25', '2', '2.5', '3', '3.5', '4', '6', '8', '10', '25', '50', '51']
FLOWS = ['0', '30', '150', '300', '700', '900']
SIDES = [('yes', 'no'), ('no', 'no'), ('no', 'yes'), ('yes', 'yes')]

# Cases chosen for a reason. The name says which.
NAMED = {
    'garage': GARAGE,
    'attic': ATTIC,
    'attic-with-open-roof': {**ATTIC, 'A_o': '0.4'},
    'attic-nearly-airtight': {**ATTIC, 'A_o': '0.02'},
    'attic-exactly-at-the-upper-limit': {**ATTIC, 'A_o': '0.24'},
    'attic-exactly-at-the-lower-limit': {**ATTIC, 'A_o': '0.024'},
    'attic-without-openings': {**ATTIC, 'A_o': '0'},
    'veranda-said-to-be-insulated': {**GARAGE, 'space': 'veranda', 'ue_insulated': 'yes'},
    'known-flow-between-two-columns': {**FLOW, 'Q_ue': '90'},
    'known-flow-between-two-columns-of-table-3': {**FLOW, 'Q_ue': '90', 'iu_insulated': 'no'},
    'known-flow-between-two-columns-of-table-4': {**FLOW, 'Q_ue': '500', 'iu_insulated': 'no', 'ue_insulated': 'yes'},
    'known-flow-between-two-columns-of-table-5': {**FLOW, 'Q_ue': '800', 'ue_insulated': 'yes'},
    **{f'table-{table}-row-{i + 1}-column-{k + 1}': {**FLOW, 'A_iu': str(float(row) * 34), 'Q_ue': flow, 'iu_insulated': iu, 'ue_insulated': ue}
       for table, (iu, ue) in enumerate(SIDES, 2) for i, row in enumerate(ROWS) for k, flow in enumerate(FLOWS)},
    **{f'kind-{space}': {**GARAGE, 'space': space, 'iu_insulated': 'no'} for space in ['storeroom', 'corridor-closed', 'corridor-open', 'strongly-ventilated', 'corridor-smoke-vent', 'hall-doors-stay-open', 'hall-doors-close', 'other']},
    'refused-flow-beyond-the-last-column': {**FLOW, 'Q_ue': '901'},
    'refused-without-contact-with-the-house': {**GARAGE, 'A_iu': '0'},
    'refused-without-outer-wall': {**GARAGE, 'A_ue': '0'},
    'refused-negative-flow': {**FLOW, 'Q_ue': '-1'},
    'refused-attic-without-area': {**ATTIC, 'A_c': '0'},
    'refused-negative-openings': {**ATTIC, 'A_o': '-0.1'},
}

SAME = 'a column head gives the value of that column from either side'

# Swapped comparisons that change no result, with the reason.
AT_THE_LIMIT = {
    **{f'colonne: U_V_ue < U_colonne[{k}] -> U_V_ue <= U_colonne[{k}]': SAME for k in range(2, 6)},
    'domain: A_ue > 0 -> A_ue >= 0': 'the ratio divides by the area, so 0 is refused too',
    'domain: A_c > 0 -> A_c >= 0': 'the class of an attic divides by the area, so 0 is refused too',
}
