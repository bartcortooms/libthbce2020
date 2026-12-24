from samples import pick

WORKS = ['new-part', 'storey-on-top', 'attic-of-a-house', 'attic-of-another-building', 'intermediate-floor', 'existing-room']


def works(kind, **changes):
    return {'travaux': kind, 'accolee': 'no', 'communique': 'no', 'h_faitage': '0', 'enveloppe': 'kept', 'parois': 'kept', **changes}


def attic(rise, **changes):
    return works('attic-of-a-house', **{'h_faitage': rise, 'enveloppe': 'changed', **changes})


def draw(rng):
    given = works(rng.choice(WORKS), accolee=rng.choice(['yes', 'yes', 'no']), communique=rng.choice(['yes', 'yes', 'no']), enveloppe=rng.choice(['kept', 'changed']), parois=rng.choice(['kept', 'built', 'none-left']))
    if given['enveloppe'] == 'changed':
        given['h_faitage'] = rng.choice(['0', '1.8', pick(rng, 0, 3, 1)])
    return given


NAMED = {
    'new-room-with-a-door-into-the-house': works('new-part', accolee='yes', communique='yes'),
    'new-room-without-a-door-into-the-house': works('new-part', accolee='yes'),
    'new-room-across-the-garden': works('new-part', communique='yes'),
    'storey-on-top': works('storey-on-top'),
    'attic-raised-by-1.8': attic('1.8'),
    'attic-raised-by-1.7': attic('1.7'),
    'attic-with-a-dormer': attic('0'),
    'attic-as-it-was': works('attic-of-a-house'),
    'attic-of-a-block-raised-by-2': works('attic-of-another-building', h_faitage='2', enveloppe='changed'),
    'attic-of-a-block-as-it-was': works('attic-of-another-building'),
    'intermediate-floor': works('intermediate-floor'),
    'intermediate-floor-with-new-windows': works('intermediate-floor', enveloppe='changed'),
    'garage-into-a-bedroom': works('existing-room'),
    'barn-with-a-rebuilt-wall': works('existing-room', parois='built'),
    'barn-built-again-against-the-house-with-a-door': works('existing-room', parois='none-left', accolee='yes', communique='yes'),
    'barn-built-again-without-a-door': works('existing-room', parois='none-left', accolee='yes'),
    'barn-built-again-across-the-garden': works('existing-room', parois='none-left'),
    'refused-lower-ridge': works('storey-on-top', h_faitage='-1'),
    'refused-higher-ridge-in-the-same-envelope': attic('2', enveloppe='kept'),
}
