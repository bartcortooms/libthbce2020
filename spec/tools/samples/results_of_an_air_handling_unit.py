from samples import pick

GROUP = {'W_aux_v_gr_ZN': '180', 'q_m_sou_cond_g': '0.9', 'q_m_sou_spec_g': '0.8', 'q_m_spec_ZN': '0.3', 'q_spec_souffle_ZN': '900', 'q_spec_souCH': '2700'}
UNIT = {'chauffe': '1', 'refroidit': '0', 'tau_ch': '0.4', 'tau_fr': '0.3', 'type_ete': 'indirect', 'Aut_adiab': '1', 'W_vent_ZN': '300', 'Pvent_rep': '900', 'Pvent_sou': '1200', 'W_ech': '60', 'W_ech_rec': '0', 'W_aux_adiab_ZN': '15', 'W_aux_adiab_rec': '40', 'W_elec_PH_S': '20', 'W_elec_PH_S_rec': '55',
        'T_air_extrait_ZN': '12', 'T_air_extrait_rec': '14', 'q_m_air_extrait_ZN': '0.4', 'q_m_air_extrait_rec': '0.6', 'theta_an_ZN': '6', 'theta_an_rec': '5', 'theta_souf_mel_ZN': '15', 'theta_souf_mel_rec': '17', 'Q_ag_ZN': '200', 'Q_ag_rec': '700', 'q_m_air_neuf_ZN': '0.5', 'q_m_air_neuf_rec': '0.7', 'omega_ZN': '0.009', 'omega_ch': '0.0085', 'omega_fr': '0.007'}


def unit(*groups, **changed):
    """One hour of one unit, with a list of what differs from GROUP for each group."""
    given = {**UNIT, **{name: [str({**GROUP, **group}[name]) for group in groups] for name in GROUP}}
    return {**given, **{name: str(value) for name, value in changed.items()}}


def draw(rng):
    groups = [{'W_aux_v_gr_ZN': pick(rng, 0, 900), 'q_m_sou_cond_g': '0' if number and rng.random() < 0.2 else pick(rng, 0.01, 4), 'q_spec_souffle_ZN': rng.randint(0, 3000), 'q_spec_souCH': rng.randint(0, 9000)} for number in range(rng.choice([1, 2, 2, 3]))]
    for group in groups:
        group['q_m_sou_spec_g'] = str(round(float(group['q_m_sou_cond_g']) * rng.choice([0, 0.5, 0.9, 1]), 4))
        group['q_m_spec_ZN'] = rng.choice(['0', pick(rng, 0, 2), pick(rng, 0, 2)])
    wet = rng.choice(['none', 'none', 'direct', 'indirect', 'indirect'])
    powers = {name: rng.choice(['0', pick(rng, 0, 900)]) for name in ('W_ech', 'W_ech_rec', 'W_aux_adiab_ZN', 'W_aux_adiab_rec', 'W_elec_PH_S', 'W_elec_PH_S_rec')}
    return unit(*groups, chauffe=rng.choice(['0', '1']), refroidit=rng.choice(['0', '1']), tau_ch=rng.choice(['1', '0', pick(rng, 0, 1), pick(rng, 0, 1)]), tau_fr=rng.choice(['1', '0', pick(rng, 0, 1), pick(rng, 0, 1)]), type_ete=wet, Aut_adiab=rng.choice(['0', '1', '1']), W_vent_ZN=pick(rng, 0, 3000), Pvent_rep=pick(rng, 0, 3000), Pvent_sou=pick(rng, 0, 3000), **powers,
                T_air_extrait_ZN=pick(rng, 2, 26), T_air_extrait_rec=pick(rng, 2, 26), q_m_air_extrait_ZN=pick(rng, 0, 4), q_m_air_extrait_rec=pick(rng, 0, 4),
                theta_an_ZN=pick(rng, -5, 30), theta_an_rec=pick(rng, -5, 30), theta_souf_mel_ZN=pick(rng, 5, 25), theta_souf_mel_rec=pick(rng, 5, 25), Q_ag_ZN=rng.choice(['0', pick(rng, 0, 4000)]), Q_ag_rec=rng.choice(['0', pick(rng, 0, 4000)]),
                q_m_air_neuf_ZN=pick(rng, 0, 4), q_m_air_neuf_rec=pick(rng, 0, 4), **{name: pick(rng, 0.001, 0.018, 4) for name in ('omega_ZN', 'omega_ch', 'omega_fr')})


OTHER = {'W_aux_v_gr_ZN': '215', 'q_m_sou_cond_g': '0.35', 'q_m_sou_spec_g': '0.35', 'q_m_spec_ZN': '0.1'}
STILL = {'q_m_sou_cond_g': '0', 'q_m_sou_spec_g': '0', 'q_m_spec_ZN': '0'}

# Cases chosen for a reason. The name says which.
NAMED = {
    'part-of-the-hour': unit({}, OTHER),
    'whole-hour': unit({}, OTHER, tau_ch='1'),
    'no-second-calculation': unit({}, OTHER, chauffe='0', tau_ch='0.7'),
    'no-second-calculation-and-no-air': unit({**OTHER, **STILL}, chauffe='0'),
    'pump-that-may-not-run': unit({}, OTHER, Aut_adiab='0', W_aux_adiab_ZN='0'),
    'water-in-the-supply-air': unit({}, OTHER, type_ete='direct', Aut_adiab='0', W_aux_adiab_ZN='0'),
    'no-extracted-air': unit({}, q_m_air_extrait_ZN='0', q_m_air_extrait_rec='0'),
    'group-without-inlets': unit({}, {**STILL, 'W_aux_v_gr_ZN': '0'}),
    'refused-no-group': unit(),
    'cools': unit({}, OTHER, chauffe='0', refroidit='1'),
    'heats-and-cools': unit({}, OTHER, refroidit='1'),
    'heats-and-cools-for-more-than-an-hour-together': unit({}, OTHER, refroidit='1', tau_ch='0.9', tau_fr='0.8'),
    'heats-and-cools-for-no-time': unit({}, refroidit='1', tau_ch='0', tau_fr='0'),
    'refused-heats-by-half': unit({}, chauffe='0.5'),
    'refused-cools-by-half': unit({}, refroidit='0.5'),
    'refused-evaporation-by-half': unit({}, Aut_adiab='0.5'),
    'refused-more-than-an-hour': unit({}, tau_ch='1.1'),
    'refused-negative-time': unit({}, tau_ch='-0.1'),
    'refused-more-than-an-hour-of-cold': unit({}, tau_fr='1.1'),
    'refused-negative-time-of-cold': unit({}, tau_fr='-0.1'),
    **{f'refused-negative-{name}': unit({}, **{name: '-1'}) for name in ('W_vent_ZN', 'Pvent_rep', 'Pvent_sou', 'W_ech', 'W_ech_rec', 'W_aux_adiab_ZN', 'W_aux_adiab_rec', 'W_elec_PH_S', 'W_elec_PH_S_rec', 'q_m_air_extrait_ZN', 'q_m_air_extrait_rec', 'Q_ag_ZN', 'Q_ag_rec', 'q_m_air_neuf_ZN', 'q_m_air_neuf_rec')},
    'refused-negative-part-of-a-group': unit({'W_aux_v_gr_ZN': '-1'}),
    'refused-negative-first-volume': unit({'q_spec_souffle_ZN': '-1'}),
    'refused-negative-active-volume': unit({'q_spec_souCH': '-1'}),
    'refused-negative-flow': unit({}, {'q_m_sou_cond_g': '-0.1', 'q_m_sou_spec_g': '-0.1'}),
    'refused-no-air': unit(STILL),
    'cools-and-the-group-gets-air-only-then': unit({'q_m_spec_ZN': '0'}, OTHER, chauffe='0', refroidit='1'),
    'cools-for-no-time-without-other-air': unit({'q_m_spec_ZN': '0'}, chauffe='0', refroidit='1', tau_fr='0'),
    'refused-more-air-than-the-fan-moves': unit({'q_m_sou_spec_g': '1'}),
    'refused-negative-air-for-the-group': unit({'q_m_sou_spec_g': '-0.1'}),
    'refused-negative-first-air': unit({'q_m_spec_ZN': '-0.1'}),
}
