# People at home at night and in the evening, all of Wednesday afternoon and the weekend.
WEEK = ['0' if day < 5 and 10 <= hour < 18 and not (day == 2 and hour >= 14) else '1' for day in range(7) for hour in range(24)]


def draw(rng):
    share = rng.random()
    return {'p_s_occ': ['1' if rng.random() < share else '0' for _ in range(168)]}


# Cases chosen for a reason. The name says which.
NAMED = {
    'people-at-work-by-day': {'p_s_occ': WEEK},
    'always-somebody-there': {'p_s_occ': ['1'] * 168},
    'offices-five-days-of-ten-hours': {'p_s_occ': ['1' if day < 5 and 8 <= hour < 18 else '0' for day in range(7) for hour in range(24)]},
    'nobody-ever-there': {'p_s_occ': ['0'] * 168},
    'refused-one-day-only': {'p_s_occ': WEEK[:24]},
    'refused-half-occupied': {'p_s_occ': ['0.5', *WEEK[1:]]},
}
