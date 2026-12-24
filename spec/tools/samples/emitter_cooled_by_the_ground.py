from samples import pick


def emitter(need, on='1', water='18.5', air='28', walls='27.5', kind='cooled-ceiling', share='0.6', back='0.1', size='300', size_30='220', flow='0.5', length='40', loss='0.3', fan='0', standby='0'):
    """need and fans in W, temperatures in °C, sizes in W/K, flow in m3/h, length of the pipes in m and their loss in W/(m.K)."""
    return {'Is_On': str(on), 'theta_d_dist': str(water), 'phi_crois_raf': str(need), 'theta_i_moy_0_0': str(air), 'theta_rm_moy_0_0': str(walls), 'Typologie_Emetteur_Froid': kind, 'P_em_conv_own': str(share),
            'P_per': str(back), 'K_em_100': str(size), 'K_em_30': str(size_30), 'q_nom_em': str(flow), 'L_vc': str(length), 'U_vc': str(loss), 'P_VCV_MV': str(fan), 'P_VCV_veille': str(standby)}


def draw(rng):
    flow = rng.uniform(0.05, 2)
    size = flow * 1170 * rng.uniform(0.1, 1.2)
    air = rng.uniform(22, 32)
    water = rng.uniform(16, 25)
    full = max(20, size * (air - water))
    return emitter(rng.choice([0, -1, -1, -1, -1, -1]) * int(full * rng.uniform(0.02, 1.3)), on=rng.choice(['1', '1', '1', '1', '0']), water=f'{water:.1f}', air=f'{air:.1f}', walls=f'{air + rng.uniform(-2, 2):.1f}',
                   kind=rng.choice(['cold-air', 'cold-beam', 'cooled-ceiling', 'cooled-wall', 'cooled-floor', 'own']), share=pick(rng, 0, 1, 2), back=rng.choice(['0', pick(rng, 0, 0.4, 2)]),
                   size=f'{size:.0f}', size_30=f'{max(1, int(size * rng.uniform(0.4, 1)) - 1)}', flow=f'{flow:.3f}', length=str(rng.randint(0, 80)), loss=pick(rng, 0, 0.6, 2),
                   fan=rng.choice(['0', str(rng.randint(5, 80))]), standby=rng.choice(['0', str(rng.randint(1, 5))]))


# At these limits both forms give the same, or refuse.
AT_THE_LIMIT = {
    'q_eff_em: abs(phi_utile_eff) > abs(phi_utile_30) -> abs(phi_utile_eff) >= abs(phi_utile_30)': 'the two lines meet there',
    'theta_r_dist_em: H_eff < UA_vc / 2 -> H_eff <= UA_vc / 2': 'the equation gives the temperature of the air there',
    'domain: q_nom_em > 0 -> q_nom_em >= 0': 'the equations divide by it',
    'domain: P_per < 1 -> P_per <= 1': 'Eq. 1610 divides by the rest',
}

# Cases chosen for a reason. The name says which.
NAMED = {
    'less-than-30-percent': emitter(-600),
    'between-the-two-flows': emitter(-1400),
    'more-than-it-can': emitter(-5000),
    'nothing-asked': emitter(0, fan=40, standby=2),
    'not-permitted': emitter(-1400, on=0, fan=40, standby=2),
    'fan-coil': emitter(-1400, kind='cold-air', fan=40, standby=2),
    'cold-beam': emitter(-1400, kind='cold-beam'),
    'cooled-wall': emitter(-1400, kind='cooled-wall'),
    'cooled-floor': emitter(-1000, kind='cooled-floor', back='0.2'),
    'own-share': emitter(-1400, kind='own'),
    'all-to-the-air': emitter(-1400, kind='own', share=1),
    'nothing-to-the-air': emitter(-1400, kind='own', share=0),
    'no-pipes-and-no-back': emitter(-1400, length=0, back=0),
    'pipes-that-lose-nothing': emitter(-1400, loss=0),
    'water-warmer-than-the-room': emitter(-300, water=24, air=23, walls=23),
    'water-as-warm-as-the-room': emitter(-300, water=23, air=23, walls=23),
    'same-size-at-both-flows': emitter(-1500, size=220),
    'very-large-emitter': emitter(-9000, size=2000, size_30=1500),
    'refused-indicator': emitter(-600, on='0.5'),
    'refused-heating': emitter(100),
    'refused-no-flow': emitter(-600, flow=0),
    'refused-share-below-zero': emitter(-600, share='-0.1'),
    'refused-share-above-one': emitter(-600, share='1.1'),
    'refused-back-below-zero': emitter(-600, back='-0.1'),
    'refused-all-from-behind': emitter(-600, back=1),
    'emitter-of-no-size': emitter(-600, size=0, size_30=0),
    'very-little-water': emitter(-12),
    'very-little-water-and-air-colder-than-the-walls': emitter(-10, air=18, walls=28, kind='cooled-floor'),
    'refused-negative-size': emitter(-600, size_30=-1),
    'refused-smaller-with-more-water': emitter(-600, size=200),
    'refused-negative-length': emitter(-600, length=-1),
    'refused-negative-loss': emitter(-600, loss='-0.1'),
    'refused-endless-pipes': emitter(-600, length=9000, loss=1),
    'refused-negative-fan': emitter(-600, fan=-1),
    'refused-negative-standby': emitter(-600, standby=-1),
}
