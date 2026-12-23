"""Connect the components: python3 spec/tools/chain.py [--tries N]

First every `from`: the named component must exist, give that value, and give it in the same unit.
Then the components of a group run one after the other on random groups, each on the results of the ones before.
What no single component can show is checked at the end: the heat of the whole group balances, and one temperature added everywhere is added to every result.
"""
import random
import sys
from collections import Counter

import samples
from samples import pick
from thspec import ROOT, Component, SpecError, parse_unit

GROUP = ['opaque-walls', 'thermal-bridges', 'group-windows', 'group-exchanges', 'group-gains', 'group-heat-balance']
TEMPERATURES = ['theta_a', 'theta_e', 'theta_mq_previous']
GAINS = ['phi_int_conv', 'phi_int_occ_conv', 'phi_recup_conv', 'F_ecl_c']
RADIANT = ['phi_int_rad', 'phi_int_occ_rad', 'phi_recup_rad', 'F_ecl_r']


def everything():
    return {p.stem: Component.load(p.stem) for p in sorted((ROOT / 'components').glob('*.yaml'))}


def broken_links(components):
    """Links that lead nowhere. A component that does not exist yet is not an error, and is listed apart."""
    broken, missing = [], set()
    for name, component in components.items():
        for key, item in component.data['inputs'].items():
            source = item.get('from')
            if not source:
                continue
            if source not in components:
                missing.add(f'{name}.{key} from {source}')
                continue
            other = components[source].data
            if key not in other['outputs']:
                broken.append(f'{name}.{key}: {source} has no such result')
            elif parse_unit(item['unit']) != parse_unit({**other['equations'], **other['inputs']}[key]['unit']):
                broken.append(f'{name}.{key}: another unit than in {source}')
    return broken, sorted(missing)


def draw(rng):
    """The inputs of a whole group. A single value has one name in the whole group. A list belongs to its component."""
    given = {}
    for name in GROUP:
        for key, value in samples.of(name).draw(rng).items():
            given.setdefault(f'{name}.{key}' if key in given and isinstance(value, list) else key, value)
    # The samples of one component reach further than an ordinary group, for instance walls beside a very cold buffer space.
    for name in ('b_therm_k', 'b_therm_l'):
        given[name] = [b if float(b) >= 0 else pick(rng, 0, 1, 2) for b in given[name]]
    return {**given, 'H_ges_b': [h.lstrip('-') for h in given['H_ges_b']], 'A_b': ['1' if a == '0' else a for a in given['A_b']]}


def run(components, given):
    """Everything the group components calculate, each on the results of the ones before."""
    values = dict(given)
    for name in GROUP:
        component = components[name]
        wanted = {**component.data['inputs'], **(component.data.get('state') or {})}
        try:
            found = component.run({key: values.get(f'{name}.{key}', values.get(key)) for key in wanted})
        except SpecError as error:
            raise SpecError(f'{name}: {error}') from error
        values.update({key: found[key] for key in {*wanted, *component.data['outputs']}})
        values.update({key: found[key] for key in ('h_is', 'q_ma', 'C_a', 'C_v', 'phi_sh') if key in found})
    return values


def imbalance(v):
    """Heat that enters the group in the hour, less the heat that its mass stores, in W.

    Air, windows, people, appliances and emitters are counted from the first inputs, walls from their totals.
    """
    glass = {key: sum(map(float, v[key + '_b'])) for key in ('H_ges', 'F_s1', 'F_s2', 'F_s3', 'F_tvc')}
    air = sum(q * (v['C_a'] + v['C_v'] * w) * (t - v['theta_i_mean']) for q, w, t in zip(v['q_entering'], v['omega_a'], v['theta_a']))
    windows = glass['H_ges'] * float(v['theta_e'] - v['theta_s_mean']) + glass['F_s1'] + glass['F_s2'] + glass['F_s3'] + glass['F_tvc']
    walls = v['H_gemq'] * (v['theta_e'] - v['theta_mq_mean']) + v['phi_sh'] * (1 + v['H_gemq'] / v['H_gmqs'])
    radiant = sum(v[key] for key in RADIANT) + v['phi_sys_rad']
    # Eqs. 361 and 372: the windows let out a part of the radiant heat that they receive.
    let_out = glass['H_ges'] * float(radiant / (v['h_is'] * v['A_tparois']))
    inside = sum(v[key] for key in GAINS) + v['phi_sys_conv'] + radiant - let_out + v['phi_mq_seq'] + v['phi_mq_ann']
    stored = v['C_mq'] * (v['theta_mq_end'] - v['theta_mq_previous']) * 5 / 18 / v['dt']
    return float(air + walls + inside - stored) + windows


def add(value, more):
    return [str(float(x) + more) for x in value] if isinstance(value, list) else str(float(value) + more)


def test(components, tries, seed=1):
    rng, faults, refused, balanced = random.Random(seed), [], Counter(), 0
    results = components['group-heat-balance'].data['outputs']
    for number in range(tries):
        given = draw(rng)
        try:
            values = run(components, given)
        except SpecError as error:
            refused[str(error)] += 1
            continue
        balanced += 1
        if abs(imbalance(values)) > 1e-6:
            faults.append(f'group {number}: {float(imbalance(values)):.6g} W appear from nowhere')
        warmer = run(components, {**given, **{key: add(given[key], 8) for key in TEMPERATURES}})
        for key in results:
            if abs(warmer[key] - values[key] - 8) > 1e-6:
                faults.append(f'group {number}: {key} rises by {float(warmer[key] - values[key]):.6g} K and not by 8')
    return faults, refused, balanced


def main():
    components = everything()
    broken, missing = broken_links(components)
    tries = int(sys.argv[sys.argv.index('--tries') + 1]) if '--tries' in sys.argv else 100
    faults, refused, balanced = test(components, tries)
    print(f'{balanced} groups calculated, {sum(refused.values())} refused')
    for reason, count in refused.most_common():
        print(f'  refused {count} times: {reason}')
    if missing:
        print('not written yet: ' + ', '.join(missing))
    print('\n'.join([*broken, *faults[:20]]) or 'chain: ok')
    return not broken and not faults and balanced > tries / 2


if __name__ == '__main__':
    sys.exit(not main())
