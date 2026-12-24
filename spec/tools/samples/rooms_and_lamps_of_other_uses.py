from thspec import Component

T78 = Component.load('rooms-and-lamps-of-other-uses').data['tables']['T78_Eiref']['values']


def rooms(use, kinds, area='500', calculation='Th-C', roof='no', **given):
    n = len(kinds)
    lists = {'Ratio_local': [str(round(0.9 / n, 3))] * n if n else [], 'Ratio_ecl_nat': ['1'] * n, 'P_ecl_tot_projet': ['8'] * n, 'P_ecl_aux_projet': ['0.3'] * n,
             'Gest_ecl_projet': ['1'] * n, 'Grad_ecl_projet': ['1'] * n, 'Fr_Grad_ecl_projet': ['1'] * n, 'Ei_proj': ['0'] * n, 'Eff_ecl_immo_projet': ['0.02'] * n, **given}
    return {'calculation': calculation, 'Usage_number': use, 'A_gr': area, 'type_local': list(kinds), 'baies_type_1': roof, **lists}


def draw(rng):
    use = rng.choice(list(T78))
    kinds = [rng.choice(list(T78[use])) for _ in range(rng.randint(1, 4))]
    roof = rng.choice(['yes', 'no', 'no'])

    def each(values):
        return [rng.choice(values) for _ in kinds]

    return rooms(use, kinds, str(rng.randint(20, 3000)), rng.choice(['Th-B', 'Th-C', 'Th-C', 'Th-D']), roof,
                 Ratio_local=each(['0.05', '0.1', '0.2', '0.25']), Ratio_ecl_nat=['1'] * len(kinds) if roof == 'yes' else each(['0', '0.3', '0.65', '1']),
                 P_ecl_tot_projet=each(['0', '2', '4', '5.5', '9', '10', '14']), P_ecl_aux_projet=each(['0', '0.2', '0.5']),
                 Gest_ecl_projet=each('01234'), Grad_ecl_projet=each('01234'), Fr_Grad_ecl_projet=each('112'),
                 Ei_proj=each(['200', '300', '500']), Eff_ecl_immo_projet=each(['0.01', '0.012', '0.02', '0.035']))


def office(power, light='500', efficiency='0.02', **more):
    return rooms('3', ['office'], P_ecl_tot_projet=[power], Ei_proj=[light], Eff_ecl_immo_projet=[efficiency], **more)


def one(**changed):
    return rooms('4', ['classroom'], **changed)


HALLS = {'17': ['sales-area-above-300-m2', 'sales-area-up-to-300-m2'], '23': ['production-area', 'office'], '24': ['production-area', 'office'], '25': ['sports-hall', 'showers'], '28': ['sports-hall', 'showers']}
NAMED = {
    'office-building': rooms('3', list(T78['3']), Ratio_local=['0.6047', '0.1047', '0.2558', '0.0348'], Ratio_ecl_nat=['1', '0.8', '0.3', '0'], P_ecl_tot_projet=['7', '9', '4', '5'],
                             Ei_proj=['500', '0', '0', '0'], Eff_ecl_immo_projet=['0.02', '0', '0', '0'], Gest_ecl_projet=['1', '4', '3', '3'], Grad_ecl_projet=['2', '1', '1', '0']),
    'office-building-in-the-bbio': rooms('3', list(T78['3']), calculation='Th-B', Gest_ecl_projet=list('3401'), Grad_ecl_projet=list('2340'), Fr_Grad_ecl_projet=list('2212')),
    **{f'use-{use}-{when}': rooms(use, list(T78[use]), calculation=calculation, Gest_ecl_projet=[gest] * len(T78[use])) for use in T78 for when, calculation, gest in
       (('in-the-bbio', 'Th-B', '1'), ('with-a-switch', 'Th-C', '1'), ('with-a-detector', 'Th-C', '3'), ('with-a-switch-and-a-detector', 'Th-C', '4'))},
    **{f'controls-{a}-and-{b}': rooms('4', ['classroom', 'rest-room'], Gest_ecl_projet=[a, a], Grad_ecl_projet=[b, b]) for a in '01234' for b in '013'},
    'office-with-enough-light': office('9', '400'), 'office-with-exactly-enough-light': office('8', '400'), 'office-that-lacks-light': office('6'), 'office-with-lamps-like-the-added-ones': office('3', '500', '0.01'),
    'office-without-lamps': office('0'), 'office-just-below-10-watts': office('9.99', '500', '0.04'), 'office-with-10-watts': office('10', '500', '0.04'),
    'office-without-lamps-and-efficiency': office('0', '500', '0'), 'office-without-an-efficiency-in-the-bbio': office('6', '500', '0', calculation='Th-B'), 'office-with-exactly-10-watts-and-no-efficiency': office('10', '500', '0'), 'office-with-much-power-and-no-efficiency': office('12', '500', '0'), 'refused-office-without-an-efficiency': office('6', '500', '0'), 'office-in-summer': office('6', calculation='Th-D'), 'office-in-the-bbio': office('6', calculation='Th-B'),
    'office-in-a-school': rooms('4', ['office'], P_ecl_tot_projet=['6'], Ei_proj=['500'], Eff_ecl_immo_projet=['0.02']),
    'meeting-room-of-an-office-building': rooms('3', ['meeting-room'], P_ecl_tot_projet=['6'], Ei_proj=['500'], Eff_ecl_immo_projet=['0.02']),
    'shop-below-the-minimum': rooms('17', ['sales-area-up-to-300-m2', 'sales-area-above-300-m2', 'circulation'], P_ecl_tot_projet=['3', '3', '3']),
    'shop-in-summer': rooms('17', ['sales-area-above-300-m2'], calculation='Th-D', P_ecl_tot_projet=['3']),
    'shop-of-an-airport': rooms('22', ['shop', 'circulation'], P_ecl_tot_projet=['3', '3']),
    **{f'bedroom-of-use-{use}-in-{calculation.lower()}': rooms(use, ['bedroom', 'toilets'], calculation=calculation, Gest_ecl_projet=['3', '3'], Grad_ecl_projet=['3', '3'], Fr_Grad_ecl_projet=['2', '2'])
       for use in ('8', '9', '19', '20') for calculation in ('Th-B', 'Th-C', 'Th-D')},
    **{f'halls-and-rooms-of-use-{use}-{how}': rooms(use, kinds, roof=roof, Ratio_ecl_nat=['1' if roof == 'yes' else '0.7', '0.4']) for use, kinds in HALLS.items()
       for how, roof in (('with-even-roof-windows', 'yes'), ('with-other-windows', 'no'))},
    'production-in-a-hospital': rooms('21', ['production-area', 'meeting-room']), 'production-in-a-hospital-at-night': rooms('20', ['production-area']),
    **{f'service-room-of-a-university-with-control-{gest}': rooms('7', ['service-room', 'classroom'], Gest_ecl_projet=[gest, '1']) for gest in '01234'},
    'rooms-without-daylight': rooms('17', ['toilets', 'service-room'], Ratio_ecl_nat=['0', '0']), 'control-of-homes-entered': one(Fr_Grad_ecl_projet=['0']),
    'room-of-no-size': rooms('4', ['classroom', 'office'], Ratio_local=['0.6', '0']), 'rooms-that-fill-the-group': rooms('4', ['classroom', 'office'], Ratio_local=['0.6', '0.4']),
    'refused-room-that-the-use-does-not-have': rooms('3', ['classroom']),
    'refused-hall-with-roof-windows-and-a-dark-part': rooms('25', ['sports-hall'], roof='yes', Ratio_ecl_nat=['0.9']),
    'refused-rooms-larger-than-the-group': rooms('4', ['classroom', 'office'], Ratio_local=['0.6', '0.5']), 'refused-one-room-larger-than-the-group': one(Ratio_local=['1.1']),
    'refused-no-floor': one(area='0'), 'refused-no-rooms': rooms('4', []),
    'refused-more-roof-daylight-than-all': rooms('25', ['sports-hall'], roof='yes', Ratio_ecl_nat=['0.5']), 'refused-negative-share': one(Ratio_local=['-0.1']), 'refused-negative-daylight': one(Ratio_ecl_nat=['-0.1']), 'refused-too-much-daylight': one(Ratio_ecl_nat=['1.1']),
    'refused-negative-power': one(P_ecl_tot_projet=['-1']), 'refused-negative-control': one(P_ecl_aux_projet=['-1']),
    'refused-negative-light': one(Ei_proj=['-1']), 'refused-negative-efficiency': one(Eff_ecl_immo_projet=['-1']),
}
# Limits where no case can tell < from <=. Read by mutate.py.
AT_THE_LIMIT = {
    'complement: P_ecl_tot_projet < Ei_proj * Eff_ecl_immo_projet -> P_ecl_tot_projet <= Ei_proj * Eff_ecl_immo_projet': 'The fixed lamps then give all the light, and 0 W/m² is added.',
    'domain: sum_over(local, Ratio_local) <= 1 + 1 / 10 ** 9 -> sum_over(local, Ratio_local) < 1 + 1 / 10 ** 9': 'The billionth is there for rounding only. A case exactly on it would depend on rounding.',
}
