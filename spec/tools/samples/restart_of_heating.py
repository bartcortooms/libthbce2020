from samples import pick

HOURS = [str(n) for n in range(7)]


def ahead(text):
    """Seven hours as letters: L in a long absence (−1), s in a short one (0), P when people are there (1)."""
    return [{'L': '-1', 's': '0', 'P': '1'}[letter] for letter in text]


def hour(ch='sssssss', fr=None, **changed):
    """One hour. The cooling follows the same scenario as the heating unless it is given."""
    return {
        'Type_pgrm_ch': '1', 'Type_pgrm_fr': '1', 'n_ahead': HOURS, 'p_ch': ahead(ch), 'p_fr': ahead(fr or ch), 'Aut_ch_eff': '1', 'Aut_fr_eff': '0',
        'theta_ext': '4', 'theta_base_ext': '-9', 'theta_iich_plus': '19', 'theta_iifr_plus': '26',
        'theta_iich_relance_1': '0', 'theta_iifr_relance_1': '100', **changed,
    }


def scenario(rng):
    """Mostly an absence that ends within the seven hours, sometimes any row of values."""
    if rng.random() < 0.15:
        return ''.join(rng.choice('LsP') for _ in HOURS)
    away = rng.choice([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 6, 6, 7])
    return (rng.choice('LLLs') * away + 'P' * 7)[:7]


def draw(rng):
    heating, cooling = str(rng.randint(17, 21)), str(rng.randint(24, 28))
    return hour(
        scenario(rng), scenario(rng), Type_pgrm_ch=rng.choice(['1', '2', '3', '3']), Type_pgrm_fr=rng.choice(['1', '2', '3']),
        Aut_ch_eff='1' if rng.random() < 0.85 else '0', Aut_fr_eff='1' if rng.random() < 0.85 else '0',
        theta_ext=pick(rng, -14, 20), theta_base_ext=rng.choice(['-3', '-6', '-9', '-11']), theta_iich_plus=heating, theta_iifr_plus=cooling,
        theta_iich_relance_1=heating if rng.random() < 0.2 else '0', theta_iifr_relance_1=cooling if rng.random() < 0.2 else '100')


def optimiser(ch, outdoors, **changed):
    return hour(ch, Type_pgrm_ch='3', theta_ext=outdoors, **changed)


def cooling(fr, **changed):
    return hour(fr, **{'Aut_ch_eff': '0', 'Aut_fr_eff': '1', 'theta_ext': '29', **changed})


# Cases chosen for a reason. The name says which.
NAMED = {
    'two-hours-before-the-return': hour('ssPPPPP'),
    'three-hours-before-it-is-too-early': hour('sssPPPP'),
    'one-hour-before-the-restart-goes-on': hour('sPPPPPP', theta_iich_relance_1='19'),
    'people-are-back': hour('PPPPPPP', theta_iich_relance_1='19'),
    'nobody-comes-within-six-hours': hour('sssssss'),
    'one-hour-before-without-a-restart': hour('sPPPPPP'),
    'long-absence-six-hours-before': hour('LLLLLLP'),
    'long-absence-five-hours-before': hour('LLLLLPP'),
    'long-absence-room-control-four-hours-before': hour('LLLLPPP', Type_pgrm_ch='2'),
    'long-absence-room-control-six-hours-before': hour('LLLLLLP', Type_pgrm_ch='2'),
    'short-absence-room-control': hour('ssPPPPP', Type_pgrm_ch='2'),
    'long-absence-that-ends-as-a-short-one': hour('ssssssP', Type_pgrm_ch='1'),
    'long-absence-with-short-hours-before-the-return': hour('LLsssPP'),
    'optimiser-after-a-short-absence': optimiser('sPPPPPP', '4'),
    'optimiser-two-hours-before-a-short-absence-ends': optimiser('ssPPPPP', '4'),
    'optimiser-at-the-base-temperature': optimiser('LLLPPPP', '-9'),
    'optimiser-below-the-base-temperature': optimiser('LLLPPPP', '-14'),
    'optimiser-in-mild-weather': optimiser('LPPPPPP', '9'),
    'optimiser-at-15-degrees': optimiser('LPPPPPP', '15'),
    'optimiser-above-15-degrees': optimiser('LPPPPPP', '18'),
    # The night of the reading late-restart: no hour starts the heating.
    'optimiser-colder-night-three-hours-before': optimiser('LLLPPPP', '-4.5'),
    'optimiser-colder-night-two-hours-before': optimiser('LLPPPPP', '-5'),
    'optimiser-colder-night-one-hour-before': optimiser('LPPPPPP', '-5'),
    # A half: 0.5, 1.5 and 2.5 h.
    'optimiser-half-an-hour': optimiser('LPPPPPP', '11'),
    'optimiser-one-and-a-half-hours': optimiser('LLPPPPP', '3'),
    'optimiser-two-and-a-half-hours': optimiser('LLLPPPP', '-5'),
    'optimiser-just-under-two-and-a-half-hours': optimiser('LLPPPPP', '-4.9'),
    'optimiser-in-a-mild-region': optimiser('LLPPPPP', '4', theta_base_ext='-3'),
    'out-of-season': hour('ssPPPPP', Aut_ch_eff='0'),
    'season-ends-during-a-restart': hour('sPPPPPP', Aut_ch_eff='0', theta_iich_relance_1='19'),
    'cooling-one-hour-before-the-return': cooling('sPPPPPP'),
    'cooling-two-hours-before-is-too-early': cooling('ssPPPPP'),
    'cooling-long-absence-three-hours-before': cooling('LLLPPPP'),
    'cooling-long-absence-room-control-two-hours-before': cooling('LLPPPPP', Type_pgrm_fr='2'),
    'cooling-long-absence-room-control-three-hours-before': cooling('LLLPPPP', Type_pgrm_fr='2'),
    'cooling-restart-goes-on': cooling('LLPPPPP', theta_iifr_relance_1='26'),
    'cooling-people-are-back': cooling('PPPPPPP', theta_iifr_relance_1='26'),
    'cooling-without-a-clock-nobody-there': cooling('sssssss', Type_pgrm_fr='3'),
    'cooling-without-a-clock-people-there': cooling('PPPPPPP', Type_pgrm_fr='3', theta_iifr_relance_1='26'),
    'cooling-out-of-season-without-a-clock': cooling('sssssss', Type_pgrm_fr='3', Aut_fr_eff='0'),
    'both-seasons-open': hour('ssPPPPP', 'sPPPPPP', Aut_fr_eff='1'),
    'a-clock-in-warm-weather': hour('ssPPPPP', theta_ext='18'),
    'optimiser-in-warm-weather-after-a-short-absence': optimiser('sPPPPPP', '18'),
    'second-return-behind-a-short-presence': hour('LLPLLLP'),
    'cooling-second-return-behind-a-short-presence': cooling('LPLPPPP'),
    'hours-in-another-order': hour(n_ahead=HOURS[::-1], p_ch=ahead('PPPPPss'), p_fr=ahead('PPPPPss')),
    'refused-six-hours': hour(n_ahead=HOURS[:6], p_ch=ahead('ssPPPP'), p_fr=ahead('ssPPPP')),
    'refused-an-hour-given-twice': hour('ssPPPPP', n_ahead=['0', '1', '2', '3', '4', '5', '5']),
    'refused-an-hour-too-far': hour('ssPPPPP', n_ahead=['0', '1', '2', '3', '4', '5', '7']),
    'refused-half-a-presence': hour(p_ch=['0.5', '1', '1', '1', '1', '1', '1']),
    'setpoint-of-zero': hour('ssPPPPP', theta_iich_plus='0'),
    'setpoint-below-zero': hour('ssPPPPP', theta_iich_plus='-1'),
    'cooling-setpoint-of-100': cooling('sPPPPPP', theta_iifr_plus='100'),
    'cooling-setpoint-above-100': cooling('sPPPPPP', theta_iifr_plus='120'),
    'cooling-setpoint-above-100-without-a-clock': cooling('sssssss', Type_pgrm_fr='3', theta_iifr_plus='120'),
    'neither-setpoint-between-the-signs': hour('ssPPPPP', 'sPPPPPP', Aut_fr_eff='1', theta_iich_plus='-1', theta_iifr_plus='120'),
    'refused-base-temperature-of-15': hour('ssPPPPP', theta_base_ext='15'),
    'refused-another-restart-setpoint': hour('ssPPPPP', theta_iich_relance_1='16'),
}

# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'Dt_optimiseur: Dt_arrondi >= duree_max -> Dt_arrondi > duree_max': 'A duration of exactly 3 h stays 3 h either way.',
    'Dt_optimiseur: Dt_arrondi <= 0 * one_hour -> Dt_arrondi < 0 * one_hour': 'A duration of exactly 0 h stays 0 h either way.',
    'domain: theta_base_ext < theta_ext_reg_sup -> theta_base_ext <= theta_ext_reg_sup': 'Refused either way: Eq. 844 divides by the difference.',
}
