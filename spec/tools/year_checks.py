"""Two checks of the year in year.py, for its options --exact and --links."""
from collections import defaultdict, deque

import year
from thspec import Component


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


# What the `meaning` of these inputs adds to their link
TWO_HOURS_AGO = {'window-opening.theta_op_2'}
NOT_IN_A_TRIAL = {'group-heat-balance.phi_sys_conv', 'group-gains.phi_sys_rad'}


class Links(year.Components):
    """Looks for the value of every input and state that has a `from` among the results of that component.

    An input needs a result of this hour, or the last one if the component does not run every hour. A state needs the one before.
    """

    def __init__(self, options=None):
        super().__init__(options)
        # component: its results, one group for each hour in which it ran: (hour, [result, ...])
        self.past = defaultdict(lambda: deque(maxlen=40))
        self.followed, self.unknown, self.wrong = defaultdict(int), set(), {}

    def make(self, component):
        links = [(name, item, source, output, item.get('per'), name in (component.data.get('state') or {})) for name, item, source, output in component.links()]
        runs = {source: list(Component.load(source).data.get('runs') or {}) for _, _, source, *_ in links}
        quick = super().make(component)

        def followed(given):
            for name, item, source, output, per, state in links:
                key = f'{component.id}.{name}'
                wanted = self.wanted(key, item, source, output, state, per, given[name], runs[source])
                if wanted is None:
                    self.unknown.add(key)
                    continue
                self.followed[key] += 1
                if not wanted:
                    self.wrong.setdefault(key, self.hour)
            result = quick(given)
            past = self.past[component.id]
            if not past or past[-1][0] != self.hour:
                past.append((self.hour, []))
            past[-1][1].append(result)
            return result
        return followed

    def wanted(self, key, item, source, output, state, per, value, runs):
        """Whether the value is right, or None if this check cannot tell."""
        def same(a, b):
            return a == b or (not isinstance(a, str) and abs(a - b) <= 1e-9)
        groups = [(hour, [result[output] for result in results]) for hour, results in self.past[source]]
        if per == 'hour' or per == 'day':
            # Many results of the past: of the last hours, the oldest first, or of the last days, the newest first
            values = [v[runs.index(item['run'])] if item.get('run') else v[-1] for hour, v in groups if per == 'day' or hour < self.hour]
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
        if key in NOT_IN_A_TRIAL and hour < self.hour:
            return None
        if not state and hour < self.hour and len(groups) > 1 and hour - groups[-2][0] == 1:
            return False        # it runs every hour and has not run in this one
        if item.get('run'):
            at = runs.index(item['run'])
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
