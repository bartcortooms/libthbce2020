from samples import pick

ROOM = {'q_fournir_occ': '0', 'q_extraire_occ': '0', 'q_fournir_inocc': '0', 'q_extraire_inocc': '0'}


def group(*rooms, I_vent='1'):
    return {'I_vent': str(I_vent), **{name: [str({**ROOM, **room}[name]) for room in rooms] for name in ROOM}}


def draw(rng):
    rooms = []
    for _ in range(rng.choice([1, 2, 3])):
        name = rng.choice(['fournir', 'fournir', 'extraire'])
        rooms.append({f'q_{name}_occ': pick(rng, 15, 600), f'q_{name}_inocc': rng.choice(['0', pick(rng, 5, 60)]), **({'q_extraire_occ': pick(rng, 15, 90)} if rng.random() < 0.2 else {})})
    return group(*rooms, I_vent=rng.choice(['0', '1', '1', '0.5']))


CLASSROOM = {'q_fournir_occ': '450', 'q_fournir_inocc': '20'}
TOILET = {'q_extraire_occ': '60', 'q_extraire_inocc': '15'}
KITCHEN = {'q_fournir_occ': '75', 'q_extraire_occ': '110', 'q_fournir_inocc': '12', 'q_extraire_inocc': '8'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'school-in-use': group(CLASSROOM, TOILET),
    'school-when-empty': group(CLASSROOM, TOILET, I_vent=0),
    'room-with-both-demands': group(KITCHEN),
    'room-with-both-demands-when-empty': group(KITCHEN, I_vent=0),
    'partly-occupied': group(CLASSROOM, KITCHEN, I_vent='0.5'),
    'equal-demands': group({'q_fournir_occ': 50, 'q_extraire_occ': 50}),
    'no-rooms': group(),
    'only-toilets': group(TOILET, TOILET),
    'refused-negative-supply': group({'q_fournir_occ': -1}),
    'refused-negative-extraction': group({'q_extraire_occ': -1}),
    'refused-negative-supply-when-empty': group({'q_fournir_inocc': -1}),
    'refused-negative-extraction-when-empty': group({'q_extraire_inocc': -1}),
    'refused-indicator-below-0': group(CLASSROOM, I_vent='-0.1'),
    'refused-indicator-above-1': group(CLASSROOM, I_vent='1.1'),
}
