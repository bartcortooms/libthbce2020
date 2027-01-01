from samples import pick

SETPOINTS = {'theta_iich_plus': '20', 'theta_iich_0': '17', 'theta_iich_minus': '12',
             'theta_iifr_plus': '25', 'theta_iifr_0': '29', 'theta_iifr_minus': '31'}


def hour(usage='2', year=1, week=1, **changed):
    """One hour. `year` and `week` go to occupation, ventilation and lighting. The setpoints and shares are invented."""
    given = {'Usage_number': usage, 'p_a_occ': year, 'p_s_occ': week, 'p_a_mob': 1, 'p_s_mob': '0.4', 'p_a_ch': 1 if year else -1, 'p_s_ch': week,
             'p_a_fr': 1 if year else -1, 'p_s_fr': week, 'p_a_vent': year, 'p_s_vent': week, 'p_a_light': year, 'p_s_light': week,
             'p_a_ECS': '1.1' if year else 0, 'p_s_ECS': '0.02', **SETPOINTS, **changed}
    return {name: str(value) for name, value in given.items()}


def draw(rng):
    def share():
        return 1 if rng.random() < 0.4 else rng.choice([0, '0.25', '0.5', '0.8'])

    def factors(names, choose):
        return {name: choose() for name in names}
    return hour(
        rng.choice(['3', '4']) if rng.random() < 0.4 else str(rng.randint(1, 28)), **factors(['p_a_occ', 'p_s_occ'], lambda: rng.randint(0, 1)),
        **factors(['p_a_ch', 'p_s_ch', 'p_a_fr', 'p_s_fr'], lambda: rng.choice([-1, 0, 0, 1, 1])),
        **factors(['p_a_mob', 'p_s_mob', 'p_a_vent', 'p_s_vent', 'p_a_light', 'p_s_light'], share),
        p_a_ECS=rng.choice(['0', '0.9', '1', '1.1']), p_s_ECS=pick(rng, 0.001, 0.05, 3))


# Cases chosen for a reason. The name says which.
NAMED = {
    'people-at-home': hour(),
    'out-for-the-day': hour(week=0),
    'week-of-holidays': hour(year=0),
    'empty-hour-in-holidays': hour(year=0, week=0),
    'office-at-the-weekend': hour('3', week=0, p_s_ch=-1, p_s_fr=-1),
    'office-in-a-week-of-holidays': hour('3', year=0),
    'school-in-a-week-of-holidays': hour('4', year=0),
    'school-in-a-week-of-lessons': hour('4'),
    'heating-reduced-and-cooling-normal': hour('4', p_s_ch=0),
    'short-reduction-in-the-year': hour(p_a_ch=0, p_a_fr=0),
    'long-reduction-in-the-week-wins': hour(p_a_ch=0, p_s_ch=-1, p_a_fr=0, p_s_fr=-1),
    'ventilation-and-lighting-at-half': hour('17', p_s_vent='0.5', p_s_light='0.5'),
    'half-a-week-of-lifts': hour('3', p_a_mob='0.5'),
    'hot-water-factor-above-one': hour(p_a_ECS='1.2'),
    'industry-in-its-week-at-half': hour('23', p_a_mob='0.5', p_a_vent='0.5', p_a_light='0.5', p_a_ECS='0.5'),
    'refused-half-a-week-of-occupation': hour('23', p_a_occ='0.5'),
    'refused-half-a-week-of-heating': hour('23', p_a_ch='0.5'),
    'refused-half-an-hour-of-cooling': hour(p_s_fr='0.5'),
    'refused-share-above-one': hour(p_s_vent='1.2'),
    'refused-mobility-above-one': hour(p_s_mob='2'),
    'refused-negative-lighting': hour(p_s_light='-1'),
    'refused-negative-hot-water': hour(p_s_ECS='-0.01'),
}
