from samples import pick

HEAT = {'share': '0', 'dried': '0', 'coil': '0.0072', 'fan': '0'}


def emitter(share='1', dried='0.16', coil='0.0085', fan='0.2'):
    """A fan coil with its rooms: by default the only one of its group, with a coil at about 11.5 °C."""
    return {'share': str(share), 'dried': str(dried), 'coil': str(coil), 'fan': str(fan)}


def hour(*emitters, flow='0.04', water='0.0005', people='0.11', other=0, V=250, rho_int='1.17', omega_i_fin='0.012', cooled=1):
    """One hour of one group: by default a house with two adults at rest on a humid summer day."""
    return {'sum_Qma': str(flow), 'sum_omega_Qma': str(water), 'w_int_occ': str(people), 'w_int': str(other), 'V': str(V), 'rho_int': str(rho_int),
            'id_bfr': str(cooled), 'Rat_eff_fr': [e['share'] for e in emitters], 'Q_m_recirc_eff': [e['dried'] for e in emitters],
            'omega_sat': [e['coil'] for e in emitters], 'Q_m_recirc': [e['fan'] for e in emitters], 'omega_i_fin': str(omega_i_fin)}


def draw(rng):
    shares = rng.choice([['1'], ['1'], ['1'], ['0.4', '0.6'], ['0.25', '0.75', '0'], []])
    dry = rng.random() < 0.3        # a hot and dry day, on which the drying can stop within the hour
    flow = 0 if not dry and rng.random() < 0.15 else pick(rng, 0.05 if dry else 0.001, 0.3, 3)
    water = 0 if flow == 0 else round(float(flow) * float(pick(rng, 0.002, 0.005, 4) if dry else pick(rng, 0.004, 0.018, 4)), 7)
    emitters = [emitter(s, rng.choice(['0', *(pick(rng, 0.01, 0.4, 3) for _ in range(3))]), pick(rng, 0.006, 0.014, 4), pick(rng, 0, 0.5, 3)) for s in shares]
    return hour(*emitters, flow=flow, water=f'{water:.7f}', people=pick(rng, 0, 0.5, 2), other=rng.choice(['0', pick(rng, 0, 1, 2)]), V=pick(rng, 20, 600, 0),
                rho_int=pick(rng, 1.1, 1.3, 2), omega_i_fin=pick(rng, 0.004, 0.016, 4), cooled=rng.choice([1, 1, 1, 1, 0]) if emitters else 0)


# Cases chosen for a reason. The name says which.
NAMED = {
    'dries-the-whole-hour': hour(emitter()),
    'stops-within-the-hour': hour(emitter(dried='0.3', coil='0.0095'), water='0.00024', people='0.05', omega_i_fin='0.0105'),
    'stops-with-a-fan-that-moves-more-air': hour(emitter('1', '0.4', '0.009', '0.5'), flow='0.1', water='0.0007', omega_i_fin='0.0098'),
    'starts-within-the-hour': hour(emitter(coil='0.0105'), flow='0.12', water='0.0018', omega_i_fin='0.0095'),
    'never-humid-enough': hour(emitter(coil='0.012'), water='0.00032', omega_i_fin='0.009'),
    'three-emitters-in-three-cases': hour(emitter('0.5', '0.08', '0.0085'), emitter('0.3', '0.05', '0.0112'), emitter('0.2', '0', '0.009', '0'), flow='0.1', water='0.0013', omega_i_fin='0.0108'),
    'one-dries-and-the-other-starts': hour(emitter('0.7', '0.3', '0.0099'), emitter('0.3', '0.05', '0.0103'), flow='0.1', water='0.00104', people='0', omega_i_fin='0.0101'),
    'fan-coil-beside-a-heater': hour(emitter(), HEAT),
    'heater-with-a-flow-of-air': hour(emitter(), emitter('0', '0.1', '0.008', '0.1')),
    'coil-without-air': hour(emitter(dried='0', fan='0')),
    'coil-without-air-in-closed-rooms': hour(emitter(dried='0', fan='0'), flow=0, water=0),
    'not-cooled-in-this-hour': hour(emitter(), cooled=0),
    'only-a-heater': hour(HEAT, cooled=0),
    'no-emitters': hour(cooled=0),
    'no-emitters-in-closed-rooms': hour(cooled=0, flow=0, water=0),
    'closed-rooms-dried-all-hour': hour(emitter(), flow=0, water=0),
    'closed-rooms-with-a-large-coil': hour(emitter(dried='1.59', coil='0.00655', fan='2'), flow=0, water=0, people=0, V=88, rho_int='1.2', omega_i_fin='0.00985'),
    'closed-rooms-that-become-humid': hour(emitter(coil='0.0098'), flow=0, water=0, people='0.3', omega_i_fin='0.0095'),
    'closed-rooms-with-dry-air': hour(emitter(coil='0.012'), flow=0, water=0, omega_i_fin='0.009'),
    'as-humid-as-the-coil-and-drier-air-enters': hour(emitter(coil='0.0085'), water='0.0002', people=0, omega_i_fin='0.0085'),
    'as-humid-as-the-coil-and-humid-air-enters': hour(emitter(coil='0.0085'), omega_i_fin='0.0085'),
    'nothing-changes': hour(emitter(coil='0.01'), flow='0.05', water='0.0005', people=0, omega_i_fin='0.01'),
    'other-moisture': hour(emitter(), other='0.4'),
    'air-below-0': hour(emitter(), flow='0.04', water='-0.000008', people=0, omega_i_fin='-0.0001'),
    'shares-that-miss-1-by-the-rounding': hour(emitter('0.999999999')),
    'refused-negative-flow': hour(emitter(), flow='-0.04'),
    'refused-water-without-air': hour(emitter(), flow=0),
    'refused-negative-moisture-of-people': hour(emitter(), people='-0.1'),
    'refused-negative-other-moisture': hour(emitter(), other='-0.1'),
    'refused-no-volume': hour(emitter(), V=0),
    'refused-no-density': hour(emitter(), rho_int=0),
    'refused-half-an-indicator': hour(emitter(), cooled='0.5'),
    'refused-negative-share': hour(emitter('-0.5'), emitter('1.5')),
    'refused-shares-below-1': hour(emitter('0.5'), emitter('0.4')),
    'refused-shares-below-1-without-cooling': hour(emitter('0.5'), emitter('0.4'), cooled=0),
    'refused-cooled-without-an-emitter': hour(HEAT),
    'refused-negative-air-of-the-coil': hour(emitter(dried='-0.1')),
    'refused-negative-air-of-the-fan': hour(emitter(fan='-0.1')),
    'refused-saturated-air-without-water': hour(emitter(coil='0')),
}

# Changed comparisons that no case can notice, because both forms give the same result.
NO_LENGTH = 'Exactly at the limit both cases give the same results, because one part of the hour then has no length'
NO_AIR = 'With 0 the humidity of the group has no value, so the case is refused either way'
AT_THE_LIMIT = {
    'cas: vapeur >= sum_Qma * omega_sat -> vapeur > sum_Qma * omega_sat': 'Then the humidity comes ever closer to that of the coil without passing it, so the other condition holds',
    'cas: omega_fin_deshu_perm >= omega_sat -> omega_fin_deshu_perm > omega_sat': NO_LENGTH,
    'cas: omega_fin_sans_deshu <= omega_sat -> omega_fin_sans_deshu < omega_sat': NO_LENGTH,
    'domain: V > 0 -> V >= 0': NO_AIR,
    'domain: rho_int > 0 -> rho_int >= 0': NO_AIR,
}
