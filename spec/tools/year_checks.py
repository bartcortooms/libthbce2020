"""Three checks of the year in year.py, for its options --exact, --links and --house."""
import copy
from collections import defaultdict, deque

import fast
import year
from thspec import Component, run_of, run_there, runs_of, serves


class Exact(year.Components):
    """Repeats every calculation of some hours in the exact evaluator of thspec.py, on the same numbers."""

    def __init__(self, options=None):
        super().__init__(options)
        self.on, self.compared, self.worst, self.wrong = False, 0, {}, []

    def make(self, component):
        quick, allowed = super().make(component), component.data['accuracy']
        limit, relative = float(allowed['absolute']), allowed.get('relative') in ('true', 'yes')

        def both(given):
            found = quick(given)
            if self.on:
                right = component.run(given, self.options.get(component.id))
                self.compared += 1
                for name, value in found.items():
                    pairs = list(zip(value, right[name])) if isinstance(value, list) else [(value, right[name])]
                    if any(isinstance(a, str) for a, _ in pairs):
                        if any(a != b for a, b in pairs):
                            self.wrong.append(f'hour {self.hour}: {component.id}.{name}')
                        continue
                    size = max([1, *(abs(float(b)) for _, b in pairs)]) if relative else 1
                    gap = max((abs(a - float(b)) for a, b in pairs), default=0) / size
                    self.worst[component.id] = max(self.worst.get(component.id, 0), gap)
                    if gap > limit:
                        self.wrong.append(f'hour {self.hour}: {component.id}.{name}')
            return found
        return both


def exact(hours, options):
    components = Exact(options)
    chosen, one = {int(i * 8760 / hours) + 1 for i in range(hours)}, year.Year(components)
    for h in range(1, 8761):
        components.on = h in chosen
        one.hour(h)
    print(f'{components.compared} calculations in {len(chosen)} hours of the year. The furthest from the exact result:')
    for name, gap in sorted(components.worst.items(), key=lambda pair: -pair[1])[:5]:
        print(f'  {name}: {gap:.1e}')
    print('\n'.join(components.wrong[:20]) or 'All lie within the accuracy of their component')
    return not components.wrong


def exists(component):
    return (year.ROOT / 'components' / f'{component}.yaml').exists()


# What the `meaning` of these inputs adds to their link
TWO_HOURS_AGO = {'window-opening.theta_op_2'}
# The link holds for the entries of the list with these words only. The others are for the user, or take any number
ONLY_ENTRIES = {f'air-entering-a-group.{name}': ('origin', {'system', 'hall'}) for name in ('theta_o', 'omega_o')}


class Links(year.Components):
    """Looks for the value of every input and state that has a `from` among the results of that component.

    An input needs a result of this hour, or the last one if the component does not run every hour. A state needs the one before.
    Of several sources a project has one, or one for each element: the value is wrong only if none of those that ran gives it.
    """

    def __init__(self, options=None):
        super().__init__(options)
        # component: its results, one group for each hour in which it ran: (hour, [result, ...])
        self.past = defaultdict(lambda: deque(maxlen=40))
        self.runs = {}     # component: the names of its runs
        self.followed, self.unknown, self.wrong = defaultdict(int), set(), {}

    def make(self, component):
        links, self.runs[component.id] = {}, list(component.data.get('runs') or {})
        for name, item, source, output in component.links():
            runs = list(Component.load(source).data.get('runs') or {}) if exists(source) else []
            links.setdefault(name, (item, name in (component.data.get('state') or {}), []))[2].append((source, output, runs))
        quick = super().make(component)

        def followed(given):
            for name, (item, state, sources) in links.items():
                key = f'{component.id}.{name}'
                value = given[name]
                if key in ONLY_ENTRIES:
                    other, words = ONLY_ENTRIES[key]
                    value = [one for one, word in zip(value, given[other], strict=True) if word in words]
                found = self.follow(key, item, sources, state, value)
                if found is None:
                    self.unknown.add(key)
                    continue
                self.followed[key] += 1
                if not found:
                    self.wrong.setdefault(key, self.hour)
            result = quick(given)
            past = self.past[component.id]
            if not past or past[-1][0] != self.hour:
                past.append((self.hour, []))
            past[-1][1].append(result)
            return result
        return followed

    def follow(self, key, item, sources, state, value):
        """Whether one of the sources that serve this run gives the value, or None if none of them has run."""
        component, name = key.split('.')
        if item.get('serves'):
            sources = [one for one in sources if serves(item, name, one[0], one[1], self.making(component))]
        def found(value):
            answers = [self.wanted(key, item, source, output, state, item.get('per'), value, runs) for source, output, runs in sources]
            return None if all(answer is None for answer in answers) else any(answers)
        whole = found(value)
        if whole is False and len(sources) > 1 and isinstance(value, list) and item.get('per') not in ('hour', 'day'):
            return all(found([one]) for one in value)
        return whole

    def making(self, component):
        """The run that this component is making now: the first in the hour is the first of its runs."""
        mine, runs = self.past[component], self.runs.get(component)
        return runs[len(mine[-1][1]) if mine and mine[-1][0] == self.hour else 0] if runs else None

    def wanted(self, key, item, source, output, state, per, value, runs):
        """Whether the value is right, or None if this check cannot tell."""
        if isinstance(run_of(item, source), dict):
            # the words of the house are not known here: one of the runs must have given it
            answers = [self.wanted(key, {**item, 'run': run}, source, output, state, per, value, runs) for run, _ in runs_of(item, source)]
            return None if all(a is None for a in answers) else any(answers)

        def same(a, b):
            return a == b or (not isinstance(a, str) and abs(a - b) <= 1e-9)
        groups, run = [(hour, [result[output] for result in results]) for hour, results in self.past[source]], run_of(item, source)
        if run == 'same':
            run = run_there(item, run, self.making(key.split('.')[0]))
            if run not in runs:
                return None
        if per == 'hour' or per == 'day':
            # Many results of the past: of the last hours, the oldest first, or of the last days, the newest first
            values = [v[runs.index(run)] if runs else v[-1] for hour, v in groups if per == 'day' or hour < self.hour]
            if per == 'day':
                values = values[::-1]
            n = len(value)
            if n > len(values):
                return None
            return all(map(same, value, values[:n] if per == 'day' else values[len(values) - n:]))
        if state:
            groups = [group for group in groups if group[0] < self.hour]
            if key in TWO_HOURS_AGO:
                groups = groups[:-1]
        if not groups:
            return None
        hour, results = groups[-1]
        if not state and hour < self.hour and len(groups) > 1 and hour - groups[-2][0] == 1:
            return False        # it runs every hour and has not run in this one
        if runs:
            at = runs.index(run)
            results = results[at:at + 1]
        elif not per and len(results) > 1:
            if hour == self.hour:
                results = results[-1:]                  # one wall or window after the other: the last result is that of this one
            elif state:
                mine = self.past[key.split('.')[0]]
                at = len(mine[-1][1]) if mine and mine[-1][0] == self.hour else 0
                results = results[at:at + 1]
        flat = [x for r in results for x in (r if isinstance(r, list) else [r])]
        # A floor has no sun and no sky, and gets a 0 of its own
        values = value if isinstance(value, list) else [value]
        return all(any(same(v, x) for x in flat) or (per == 'wall' and v == 0) for v in values)


def links(options):
    components = Links(options)
    year.whole_year(components)[0].result()
    print(f'{len(components.followed)} links followed, {sum(components.followed.values())} times')
    never = components.unknown - set(components.followed)
    print('never followed, because the component of `from` does not run in this year, or too many values: ' + ', '.join(sorted(never)))
    print('\n'.join(f'{name}: from hour {hour} on, not the value that `from` names' for name, hour in components.wrong.items()) or 'Every value came from where `from` says')
    return not components.wrong


def places(value, path=()):
    """Every value in house.json with where it stands. A list of numbers or words is one value."""
    if isinstance(value, dict):
        for name, inner in value.items():
            if name not in ('about', 'name', 'arrangements'):
                yield from places(inner, (*path, name))
    elif isinstance(value, list) and value and isinstance(value[0], dict):
        for i, inner in enumerate(value):
            yield from places(inner, (*path, i))
    else:
        yield path, value


def others(name, value):
    """Other values to try for an input, the likeliest first. A component refuses what it does not admit."""
    many = isinstance(value, list)
    if not value and many:
        return [[0.01], []]
    one = value[0] if many else value
    if isinstance(one, str):
        words = next(item['one_of'] for item in declared() if item['name'] == name and 'one_of' in item)
        found = [w for w in words if w != one]
    elif name == 'i':
        return [value[::-1]]                                     # the numbers of 36 sectors, in another order
    else:
        found = [0.3, 1, 5, 0.01, 30] if one == 0 else [one * 0.9, one * 1.1, 0, one - 1, one + 1]
    if many and len(value) > 1 and not isinstance(one, str):
        return [[x + step for x in value] for step in (0.3, 0.01, 5)]
    return [[w] * len(value) for w in found] if many else found


def declared():
    for path in sorted((year.ROOT / 'components').glob('*.yaml')):
        for name, item in Component.load(path.stem).data['inputs'].items():
            yield {'name': name, **item}


def changed(house, path, value=None, drop=False):
    house = copy.deepcopy(house)
    inner = house
    for step in path[:-1]:
        inner = inner[step]
    if drop:
        del inner[path[-1]]
    else:
        inner[path[-1]] = value
    return house


def house(only=''):
    """Leaves out and changes every value of house.json, one at a time. Those in without_effect must change nothing. Of the others it lists those that do.

    First in the five days of expected.json, each from its given state, and in the whole year if those do not change.
    `only` limits it to the values whose place begins so. The values in without_effect get their whole year together, to save time.
    """
    given, wanted, wrong, together = year.read('house'), year.read('expected'), [], year.read('house')
    components, count = year.Components(), defaultdict(int)

    def days(house):
        return [row for day, start in wanted['days'].items() for row in year.one_day(int(day), start, components, house=house)]

    def whole(house):
        one = year.whole_year(components, house=house)[0]
        return one.log, one.result()

    usual_days, usual_year = days(given), whole(given)
    for path, value in places(given):
        where, idle = '.'.join(map(str, path)), path[0] == 'without_effect'
        if not where.startswith(only):
            continue
        count['values'] += 1
        try:
            without = changed(given, path, drop=True)
            days(without)
            whole(without)
            wrong.append(f'{where} can be left out')
        except (KeyError, fast.Refused):
            pass
        for other in others(path[-1], value):
            house = changed(given, path, other)
            try:
                same = days(house) == usual_days and (idle or whole(house) == usual_year)
            except (fast.Refused, KeyError, ZeroDivisionError):
                continue
            count['changed'] += 1
            if idle:
                together = changed(together, path, other)
            if idle and not same:
                wrong.append(f'{where}: {other} instead of {value} changes the result')
            if same and not idle:
                count['changed nothing outside without_effect'] += 1
                print(f'{where}: {other} instead of {value} changes nothing')
            break
        else:
            count['no other value'] += 1
            print(f'{where}: no other value was accepted')
    if whole(together) != usual_year:
        wrong.append('without_effect: all other values together change the year')
    print(', '.join(f'{name}: {n}' for name, n in count.items()))
    print('\n'.join(wrong) or 'The year stops without any one of these values, and those in without_effect change nothing')
    return not wrong
