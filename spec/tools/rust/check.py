"""Compares the program with everything the specification can compare: check.py SPEC PROGRAM FOLDER
First the written cases of every component, with their own tolerances. Then the eight years against expected.json, expected-cep.json, expected-dh.json and
expected-homes.json, the DH that the energy use takes against six more summer years, and what the program gives itself in all fourteen against given.json.
Last a smaller tank, from which a draw takes more than one zone."""
import json
import os
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import yaml

import data

spec, program, folder = Path(sys.argv[1]), sys.argv[2], Path(sys.argv[3])
wrong = 0


def fail(text):
    global wrong
    wrong += 1
    if wrong < 30:
        print('  WRONG', text)


# --- the written cases
def flat(v): return [x for i in v for x in flat(i)] if isinstance(v, list) else [v]


def far(found, v):
    """The distance between the text of the program and the value of the file."""
    a, b = [x for x in found.split(',') if x], flat(v)
    if len(a) != len(b):
        return float('inf')
    return max([0.0, *((0.0 if x == y else float('inf')) if isinstance(y, str) else abs(float(x) - y) for x, y in zip(a, b))])


cases = 0
for path in sorted((spec / 'components').glob('*.yaml')):
    name = path.stem
    accuracy = yaml.load(path.read_text(encoding='utf8'), Loader=getattr(yaml, 'CBaseLoader', yaml.BaseLoader))['accuracy']
    written = json.loads((spec / 'vectors' / f'{name}.json').read_text())['cases']
    line = lambda c: ' '.join([f'{k}={",".join(map(str, flat(v)))}' for k, v in c['given'].items()] + [f'@{r}={o}' for r, o in (c.get('readings') or {}).items()])
    answers = subprocess.run([program, 'case', name], input='\n'.join(map(line, written)) + '\n', capture_output=True, text=True).stdout.splitlines()
    if len(answers) != len(written):
        fail(f'{name}: {len(answers)} answers for {len(written)} cases')
    for case, answer in zip(written, answers):
        cases += 1
        expect, refused = case['expect'], answer.startswith('refused')
        if refused or expect == 'refused':
            if refused != (expect == 'refused'):
                fail(f'{name} {case["id"]}: {answer[:150]}')
            continue
        found = dict(p.split('=') for p in answer.split())
        for k, v in expect.items():
            scale = max([1.0, *(abs(x) for x in flat(v) if not isinstance(x, str))]) if accuracy.get('relative') == 'yes' else 1.0
            if not far(found[k], v) / scale <= float(accuracy['absolute']):
                fail(f'{name} {case["id"]} {k}: {found[k]} for {v}')
                break
print(cases, 'written cases')

# --- the years. Where a column of the reference files is found: OF for all runs, then what the hot water has in its own places
OF = {k: f'{component}.{k}' for component, names in {
    'outdoor-climate': 'T_e theta_cw', 'season-of-the-day': 'Saison_gr Aut_ch_pro', 'zone-schedules': 'theta_iich theta_iifr i_occ_zone', 'restart-of-heating': 'theta_iich_relance i_relance',
    'running-season-of-a-group': 'Aut_ch_eff', 'group-heat-balance@real-power': 'theta_i_mean theta_i_end theta_mq_end', 'water-balance-of-a-group': 'omega_i_end',
    'heating-and-cooling-need': 'Q_sys_ch Q_sys_fr', 'temperatures-of-the-heating-pipes': 'theta_dep theta_ret q_eff', 'losses-of-the-heating-pipes': 'phi_pertes_vc_ds phi_aux_vc_ds W_aux_ds',
    'generation-control@heating': 'Q_req_tot_sr Q_req_tot_ar', 'temperature-of-a-generation@heating': 'theta_aval_ch', 'heat-pump-at-full-load@heating': 'COP_pc Pfou_pc_brut',
    'heat-pump-in-an-hour@heating': 'tau_charge', 'hot-water-needs': 'Q_w_em', 'hot-water-pipes-of-a-group': 'Q_w_2nd_e phi_pertes_vc_2nd_e', 'tank-draw@hot-water/draw-4': 'V_p_h',
    'tank-zones@hot-water/heating': 'theta_b1 theta_b2 theta_b3 theta_b4', 'tank-losses@hot-water': 'phi_pertes', 'tank-totals@hot-water': 'Q_fou_ECS Q_rest_ECS', 'recovered-losses': 'phi_recup_conv phi_recup_rad',
    'artificial-lighting': 'C_ECL_GR', 'extract-fan': 'Cvent_g', 'electricity-of-appliances': 'W_cef_mobilier', 'running-mean-outdoor-temperature': 'theta_rm',
    'summer-comfort-limit': 'theta_op_conf_ch_corr dtheta_conf_adapt', 'long-heat-storage': 'theta_ms_end phi_mq_seq', 'zone-air-balance': 'q_m_neuf_def q_m_neuf_EA',
    'extract-ventilation-of-a-dwelling': 'q_m_spec_repris', 'window-airflow': 'Qma_j'}.items() for k in names.split()}
OF |= {'theta_op_mean': 'heating-and-cooling-need.theta#4', 'theta_op_end': 'heating-and-cooling-need.theta#9', 'Rprot_south': 'window-heat-and-light@w0.Rprot', 'Rouv_south': 'window-opening@w0.Rouv_b',
       'Q_fou_ch': 'heat-pump-in-an-hour@heating.Q_fou', 'Q_cons_ch': 'heat-pump-in-an-hour@heating.Q_cons', 'phi_rejet_ch': 'heat-pump-in-an-hour@heating.phi_rejet', 'Q_req_ECS': 'generation-control@hot-water.Q_req',
       'Q_cons_ecs': 'tank-totals@hot-water.Q_cef_3_50', 'theta_aval_ecs': 'exchanger-of-a-tank-heater@hot-water/base.theta_aval', 'COP_pc_ecs': 'heat-pump-at-full-load@hot-water.COP_pc',
       'phi_rejet_ecs': 'heat-pump-in-an-hour@hot-water.phi_rejet', 'Q_inj_1': 'heat-pump-in-an-hour@hot-water.Q_fou'}
# two more homes: with cooling, and with a tank for the heating
OF |= {k: f'{component}.{k}' for component, names in {
    'fans-of-the-emitters': 'W_vent_loc_tot', 'cooling-coils-of-the-emitters': 'theta_batt', 'cooling-need-with-drying': 'Q_sys_fr_tot', 'losses-of-the-cooling-pipes': 'Q_sys_fr_ds',
    'demand-and-temperature-for-cooling@heating': 'Q_req_tot_ar_fr theta_aval_fr', 'tank-thermostat@heating': 'Q_req_sto_base', 'exchanger-of-a-tank-heater@heating/base': 'theta_aval'}.items() for k in names.split()}
OF |= {'Aut_fr_eff': 'running-season-of-a-group.Aut_fr_eff', 'theta_dep_fr': 'temperatures-of-the-cooling-pipes.theta_dep', 'EER': 'heat-pump-at-full-load@heating/cooling.COP_pc', 'Q_fou_fr': 'heat-pump-in-an-hour@heating/cooling.Q_fou',
       'Q_cons_fr': 'heat-pump-in-an-hour@heating/cooling.Q_cons', 'hors_compte': 'heat-of-several-heaters@heating.hors_compte', 'Q_fou_CH': 'tank-totals@heating.Q_fou_CH', 'phi_pertes_ch': 'tank-losses@heating.phi_pertes',
       **{f'theta_b{z}_rooms': f'tank-zones@heating/rooms-4.theta_b{z}' for z in range(1, 5)}, **{f'theta_b{z}_ch': f'tank-zones@heating.theta_b{z}' for z in range(1, 5)}}
MONTHS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334, 365]
expected = {name: json.loads((spec / 'year' / f'{name}.json').read_text()) for name in ('expected', 'expected-cep', 'expected-dh', 'expected-homes')}


def compare_given(run, lines):
    """What the program gave itself must be what given.json lists: the same names, and every value that has no rule."""
    found = {k: v for k, v in ((l.split(' ') + [''])[1:3] for l in lines if l.startswith('given '))}
    found_in = {re.sub('@g[01]([./])', lambda m: '.' if m[1] == '.' else '@', k): [] for k in found}     # the groups of a home share their entries
    for k, v in found.items():
        found_in[re.sub('@g[01]([./])', lambda m: '.' if m[1] == '.' else '@', k)].append(v)
    listed = {}
    for i in json.loads((spec / 'year' / 'given.json').read_text())['inputs']:
        if run in i.get('runs', [run]):
            name = (i['component'] + (f'@{i["use"]}' if 'use' in i else '') + '.' if 'component' in i else '') + i['input']
            if name in listed:
                fail(f'{run}: given.json has {name} twice')
            listed[name] = i.get('value')
    for name in sorted(found_in.keys() ^ listed.keys()):
        fail(f'{run}: {name} is given {"by the program and not in given.json" if name in found_in else "in given.json and not by the program"}')
    for name in found_in.keys() & listed.keys():
        for value in found_in[name] if listed[name] is not None else []:
            if value == 'varies' or far(value, listed[name] if isinstance(listed[name], list) else [listed[name]]):
                fail(f'{run}: {name} is {value} and in given.json {listed[name]}')


untaken = {}
pool = ThreadPoolExecutor(int(os.environ.get('JOBS', 3)))
started = {}        # the years that the program calculates side by side. They are compared one after the other, in the order below


def start(run, columns=None):
    data.write(spec, folder / run, run)
    of = {**OF, **({'Q_inj_1': 'joule-generator@hot-water.Q_fou'} if run == 'element' else {})}
    rows = ['rows=' + ','.join(of.get(c, c) for c in columns)] if columns else []
    started[run] = pool.submit(subprocess.run, [program, 'year', run, folder / run, 'given', *rows], capture_output=True, text=True)


def year(run, whole, common):
    """`whole` is what the file says of this run, `common` what it says of all its runs."""
    columns, limits, worst = common['columns'], common['tolerance'], 0
    done = started[run].result()
    if done.returncode:
        return fail(f'{run}: {done.stderr[-300:]}')
    (folder / f'{run}.txt').write_text(' '.join(columns) + '\n' + done.stdout)      # kept: 8760 hours, then the results of the year
    compare_given(run, done.stdout.splitlines())
    untaken[run] = {l[10:] for l in done.stdout.splitlines() if l.startswith('not-taken ')} - {l.split(' ')[1].replace('@', '#') for l in done.stdout.splitlines() if l.startswith('given ')}
    lines = [l for l in done.stdout.splitlines() if not l.startswith(('given ', 'not-taken '))]
    rows = [[float(x) for x in l.split()] for l in lines[:8760]]
    result = {k: [float(x) for x in v.split(',')] for k, v in (l.split(' = ') for l in lines[8760:])}

    def near(what, a, b, limit):
        nonlocal worst
        if a != a and b == 0:   # a machine that this run does not have
            return
        worst = max(worst, abs(a - b) / limit)
        if not abs(a - b) <= limit:
            fail(f'{run} {what}: {a} for {b}')
    for k, v in {**whole['year'], **whole.get('seasons', {}), **whole.get('adaptive_period', {}), 'first_hour_with_a_window_open': whole['first_hour_with_a_window_open']}.items():
        near(k, result[k][0], v, limits.get('year', limits.get('DH')))
    for k, v in whole['months'].items() if 'months' in whole else ():
        for m, x in enumerate(v):
            near(f'{k} month {m + 1}', result[k][m] if k in result else sum(r[columns.index(k)] for r in rows[24 * MONTHS[m]:24 * MONTHS[m + 1]]) / 1000, x, limits['month'])
    for rows_of, listed in whole['changes_of_season'].items():         # rows, or the name of each group
        if rows_of == 'columns':
            continue
        found = result['changes_of_season' if rows_of == 'rows' else f'changes_of_season.{rows_of}']
        changes, size = [found[n:n + 4] for n in range(0, len(found), 4)], len(listed[0])
        if [c[:size] for n, c in enumerate(changes) if n == 0 or c[1:size] != changes[n - 1][1:size]] != listed:
            fail(f'{run} changes of season: {changes}')
    if 'O_Cef_annuel' in result:       # the twelve months and the lump sum for cooling make the year
        for k in ('ch', 'fr', 'ecs', 'ecl', 'auxvent', 'auxdist'):
            lump = 0 if k != 'fr' else result['O_Cef_annuel'][0] - sum(result['month.O_Cef'])
            near(f'{k}, its months together', sum(result.get(f'month.O_Cef_{k}', [0])) + lump, result[f'O_Cef_imp_{k}_annuel'][0], limits['year'])
    for d, v in whole.get('DH_of_the_days', {}).items():
        near(f'DH of day {d}', sum(result['DH_h'][24 * int(d) - 24:24 * int(d)]), v, limits['DH'])
    watts = common.get('watt_columns', ['Q_sys_ch', 'Q_sys_fr'])
    for d, day in whole['days'].items():
        for n, hour in enumerate(day['hours']):
            for c, a, b in zip(columns, rows[24 * int(d) - 24 + n], hour):
                near(f'day {d} hour {n + 1} {c}', a, b, limits['hour_W' if c in watts else 'hour'])
    main = {'bbio': 'Bbio_pts', 'dh': 'DH'}.get(run, 'O_Cep_annuel')
    print(f'{run}: {main} {result[main][0]!r}, largest difference {worst:.1e} of what is allowed')


def named(part):
    """Every component.input that a house file gives itself."""
    for k, v in part.items() if isinstance(part, dict) else ():
        yield from (f'{k}.{i}' for i in (v if isinstance(v, dict) else ()))
        yield from (n for x in (v if isinstance(v, list) else [v]) for n in named(x))


def without_groups(names):
    return {re.sub('#g[01](?=[.])', '', re.sub('#g[01]/', '#', k)) for k in names}


bbio, cep, dh, homes = expected.values()
SUMMERS = (('dh-element', 'cep'), ('dh-heat-pump', 'cep'), ('dh-cooled', 'cooled'), ('dh-buffer', 'buffer'), ('dh-flats', 'flats'), ('dh-stove', 'stove'))
for run, common in (('bbio', bbio), ('element', cep), ('heat-pump', cep), ('dh', dh), *((run, {**homes, **whole}) for run, whole in homes['runs'].items())):
    start(run, common['columns'])
for run, _ in SUMMERS:
    start(run)
year('bbio', bbio, bbio)
for run in ('element', 'heat-pump'):
    year(run, cep['runs'][run], cep)
year('dh', dh, dh)
for run, whole in homes['runs'].items():
    year(run, whole, {**homes, **whole})
    house = json.loads((spec / 'year' / f'house-{run}.json').read_text())
    found = {k.replace('#second.', '#heating.') for k in without_groups(untaken.get(run, set())) - without_groups(untaken.get('element', set())) if re.sub('#[^.]*', '', k) not in set(named(house))}
    if found != set(house['given_by_a_link']):
        fail(f'{run}: the values of house-cep.json that a link gives here are not those of given_by_a_link: {sorted(found ^ set(house["given_by_a_link"]))}')
# the lump sum for cooling in the energy use takes the discomfort of that same house, which a summer year of its own gives
for run, file in SUMMERS:
    given = json.loads((spec / 'year' / f'house-{file}.json').read_text())['house']['cooling-lump-sum']['DH']
    done = started[run].result()
    if done.returncode == 0:
        compare_given(run, done.stdout.splitlines())
    (folder / f'{run}.txt').write_text(done.stdout)
    found = [[float(x) for x in l[5:].split(',')] for l in done.stdout.splitlines() if l.startswith('DH = ')]
    print(f'{run}: DH {", ".join(map(repr, found[0]))}' if found else done.stderr[-300:])
    if not found or [round(x, 1) for x in found[0]] != given:
        fail(f'{run}: DH is {given} in house-{file}.json')
# a tank of 100 L, so that hot water is drawn from the second zone too: the heat that goes in must come out, get lost or stay
data.write(spec, folder / 'small-tank', 'element')
house = folder / 'small-tank' / 'house.txt'
text = house.read_text()
house.write_text(text.replace('tank-losses#hot-water V_tot S 200\n', 'tank-losses#hot-water V_tot S 100\n'))
wanted = ['joule-generator@hot-water.Q_fou', 'tank-totals@hot-water.Q_fou_ECS', 'tank-losses@hot-water.phi_pertes', 'tank-draw@hot-water/draw-2.V_p', *(f'tank-zones@hot-water/heating.theta_b{z}' for z in range(1, 5))]
done = subprocess.run([program, 'year', 'element', folder / 'small-tank', 'rows=' + ','.join(wanted)], capture_output=True, text=True)
rows = [[float(x) for x in l.split()] for l in done.stdout.splitlines()[:8760]]
heat, out, lost, second = (sum(r[n] for r in rows) for n in range(4)) if rows else (0, 0, 0, 0)
rest = heat - out - lost - 25 * 1.163 * (sum(rows[-1][4:]) - 4 * 50) if rows else 0
print(f'tank of 100 L: {second:.0f} L in the second draw, balance {rest:.1e} Wh of {heat:.0f}')
if house.read_text() == text or second < 1 or not abs(rest) < 1e-3:
    fail('the heat of a small tank does not balance, or it has no second draw')
print(f'{wrong} wrong' if wrong else 'all as expected')
sys.exit(wrong > 0)
