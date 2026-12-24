from samples import pick


def coil(source, *flows, warming='1.0', cooling='0.8', stronger='no', summer='0'):
    """flows: air towards each group in m3/h. summer: kg/s with stronger ventilation."""
    return {'Type_eff_echangeur_PH': source, 'P_ch': str(warming), 'P_fr': str(cooling), 'q_souf_cond': [str(q) for q in flows], 'Type_Surventilation_PH': stronger, 'q_m_sou_rafnoc_cond': str(summer)}


def draw(rng):
    flows = [rng.randint(60, 900) for _ in range(rng.choice([1, 1, 2, 3]))]
    stronger = rng.choice(['no', 'yes'])
    summer = sum(flows) * rng.uniform(1.2, 3) / 3000
    most = sum(flows) / 3000 * 1.006 * 20
    return coil(rng.choice(['default', 'from-the-power', 'from-the-power', 'from-the-power']), *flows, warming=f'{most * rng.uniform(0, 0.98):.2f}',
                cooling=f'{(summer / sum(flows) * 3000 if stronger == "yes" else 1) * most * rng.uniform(0, 0.98):.2f}', stronger=stronger, summer=f'{summer:.4f}')


# Cases chosen for a reason. The name says which.
NAMED = {
    'by-default': coil('default', 200),
    'by-default-with-numbers-that-do-not-count': coil('default', 0, warming=99, cooling=99),
    'from-the-power': coil('from-the-power', 200),
    'two-groups': coil('from-the-power', 120, 80),
    'stronger-ventilation-in-summer': coil('from-the-power', 200, cooling='1.8', stronger='yes', summer='0.15'),
    'stronger-ventilation-that-is-not-there': coil('from-the-power', 200, summer='0.15'),
    'coil-without-power': coil('from-the-power', 200, warming=0, cooling=0),
    'refused-more-warming-than-the-air-can-take': coil('from-the-power', 200, warming='1.4'),
    'refused-more-cooling-than-the-air-can-take': coil('from-the-power', 200, cooling='1.4'),
    'refused-no-air': coil('from-the-power', 0),
    'refused-no-stronger-air': coil('from-the-power', 200, stronger='yes'),
    'refused-negative-warming': coil('from-the-power', 200, warming=-1),
    'refused-negative-cooling': coil('from-the-power', 200, cooling=-1),
    'refused-negative-flow': coil('from-the-power', 200, -10),
    'refused-negative-stronger-air': coil('default', 200, summer=-1),
}
