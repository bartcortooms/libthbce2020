MODELS = [f'LCP-{size}' for size in (41, 51, 61, 71, 81, 94, 104, 124, 144, 164, 194, 214, 244, 274, 294, 324)]


def draw(rng):
    return {'Modele': rng.choice(MODELS), 'Regime': str(rng.randint(1, 7))}


# Every line of Table 386, so that a wrong number in it shows.
NAMED = {f'{model}-water-{regime}': {'Modele': model, 'Regime': str(regime)} for model in MODELS for regime in range(1, 8)}
