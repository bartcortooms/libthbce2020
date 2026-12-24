from samples import pick

UNIT = {'boite_melange': '0', 'q_m_sou_cond': '0.047', 'q_m_air_neuf': '0.047', 'Pvent_sou': '23', 'theta_souf1': '18.7', 'omega_souf1': '0.005', 'theta_extr2': '20.8', 'omega_extr2': '0.007'}


def unit(**changed):
    return {**UNIT, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    flow = 0 if rng.random() < 0.07 else rng.randint(10, 3000)
    box = rng.choice(['0', '1', '1'])
    fresh = flow if box == '0' or rng.random() < 0.2 else rng.randint(0, flow)
    return unit(boite_melange=box, q_m_sou_cond=flow / 1000, q_m_air_neuf=fresh / 1000, Pvent_sou=rng.choice(['0', pick(rng, 0, 2000)]), theta_souf1=pick(rng, -15, 38), omega_souf1=pick(rng, 0, 0.016, 4), theta_extr2=pick(rng, 14, 34), omega_extr2=pick(rng, 0, 0.02, 4))


BOX = {'boite_melange': '1', 'q_m_sou_cond': '1.2'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'no-mixing-box': unit(),
    'a-third-of-fresh-air': unit(**BOX, q_m_air_neuf='0.4', Pvent_sou='900'),
    'mixing-box-with-fresh-air-only': unit(**BOX, q_m_air_neuf='1.2'),
    'mixing-box-with-stale-air-only': unit(**BOX, q_m_air_neuf='0'),
    'no-power': unit(Pvent_sou='0'),
    'unit-that-stands-still': unit(q_m_sou_cond='0', q_m_air_neuf='0'),
    'mixing-box-that-stands-still': unit(boite_melange='1', q_m_sou_cond='0', q_m_air_neuf='0'),
    'flow-just-below-the-lowest': unit(q_m_sou_cond='0.0000009', q_m_air_neuf='0.0000009'),
    'flow-just-above-the-lowest': unit(q_m_sou_cond='0.0000011', q_m_air_neuf='0.0000011'),
    'flow-at-the-lowest': unit(q_m_sou_cond='0.000001', q_m_air_neuf='0.000001'),
    'refused-negative-fresh-air': unit(**BOX, q_m_air_neuf='-0.1'),
    'refused-more-fresh-air-than-air': unit(**BOX, q_m_air_neuf='1.3'),
    'refused-stale-air-without-a-mixing-box': unit(q_m_air_neuf='0.04'),
    'refused-negative-power': unit(Pvent_sou='-1'),
    'refused-fresh-air-at-absolute-zero': unit(theta_souf1='-273'),
    'refused-stale-air-at-absolute-zero': unit(theta_extr2='-273'),
}

AT_THE_LIMIT = {}
