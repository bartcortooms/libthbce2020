"""Follow the links between the components through buildings on paper, and compare them with the sources that the official pages give.

    python3 spec/tools/follow.py                       every building in spec/buildings. Fails on a missing, wrong or double source, and on energy from nowhere
    python3 spec/tools/follow.py heat-pump             only the buildings with this in their name
    python3 spec/tools/follow.py heat-pump --open      also the links with a choice for which nobody has written the right source
    python3 spec/tools/follow.py heat-pump --nothing   also the data that no component gives here. A person enters it. Energy without a source is a fault
    python3 spec/tools/follow.py heat-pump --all       every link and what it gives
    python3 spec/tools/follow.py heat-pump --questions the same inputs without their links, for someone who answers from the pages alone

Nothing is calculated: a building says which things it has, which words of arrangements.yaml are true of each, and which components run for it.
FORMAT.md, Buildings on paper, explains the files.
"""
import argparse
import re
import sys
from functools import cache

import yaml

from thspec import ENERGY, ROOT, Component, read_yaml, run_there, runs_of, serves

SERVICES = {'heating': 'heats-rooms', 'cooling': 'cools-rooms', 'hot-water': 'makes-hot-water'}
# How a name says its service: Q_sys_ch, Q_fou_ECS, Q_cef_3_50
NAMES = {'heating': r'_ch(?![a-z])|_CH(?![A-Z])|_1_(40|50|60|engen)|^rooms-', 'cooling': r'_fr(?![a-z])|_2_(50|60)', 'hot-water': r'ecs|ECS|_3_(50|60|engen)|_e_|^draw-'}
# Where a tank or a generation takes something from its heaters, these are asked of the heater
OF_THE_HEATER = {'main-heater', 'backup-heater', 'for-a-water-loop'}
# and these are always asked of the tank, also where its heater takes something
OF_THE_TANK = {'rooms-only', 'hot-water-only', 'coil-for-the-rooms', 'backup-in-the-tank', 'four-equal-zones', 'heating-draws-from-the-tank', 'not-on-a-shared-solar-loop', 'not-behind-a-central-solar-tank'}
# component@thing/run.name, and of an input also several runs: component@thing/run|run.name
ADDRESS = re.compile(r'(?P<component>[\w-]+)@(?P<thing>[\w-]+)(/(?P<run>[\w|-]+))?\.(?P<name>\w+)')
# and these of the network, where a tank or generation takes something from it
OF_THE_COILS = {'air-unit-pipes-that-heat', 'air-unit-pipes-that-cool'}
# and these of the generation
OF_THE_GENERATION = {'in-a-cascade', 'not-in-a-cascade'}
# These hold for a pair, such as an emitter and its network, or a loop of collectors and its tank. `with` says which belong together. Of taps and of the networks of a group a building has no things
# Asked of each element of a list or sum: what it belongs to. `part_of` and `with` say it
BELONGS = {'taps-on-this-system', 'taps-draining-to-this-tank', 'networks-of-this-group', 'networks-on-this-shared-network', 'systems-of-this-group', 'in-this-generation', 'machine-on-this-source', 'borders-this-space', 'outer-face-of-this-space',
           'part-of-this-whole', 'for-the-same-whole'}
OF_A_PAIR = {'emitter-on-this-network', 'loop-of-this-tank'} | BELONGS
# The network of an air handling unit (sheet 8.11). It asks for heat or cold beside the rooms, also where it is part of them (pp. 656 and 668)
AIR_UNIT = 'pipes-to-an-air-handling-unit'
# What runs for the rooms, which are no network although they have pipes, and for the heaters
ROOMS, GENERATION = 'heating-and-cooling-need', 'generation-control'
# In these the run is a step of the tank or a place for a heater, and no service
OF_ONE_TANK = {'tank-zones', 'tank-losses', 'tank-zones-of-two-sizes', 'tank-losses-of-two-sizes', 'exchanger-of-a-tank-heater', 'tank-temperature-at-the-exchanger', 'tank-warmed-through-pipes'}


def listed(value):
    return [] if value is None or value == '' else [value] if isinstance(value, str) else list(value)


@cache
def component_of(name):
    return Component.load(name)


@cache
def known_words():
    return set(read_yaml(ROOT / 'arrangements.yaml'))


def service_of(*names):
    """The service that the first of these runs, outputs or inputs names."""
    for name in names:
        found = [service for service, pattern in NAMES.items() if name == service or name and re.search(pattern, name)]
        if len(found) == 1:
            return found[0]
    return None


def spread(label):
    """One address for each of its runs: a@b/c|d.e is a@b/c.e and a@b/d.e."""
    at = ADDRESS.fullmatch(label)
    return [address(at['component'], at['thing'], run, at['name']) for run in (at['run'] or '').split('|')] if at else [label]


def address(component, thing, run, name):
    return f'{component}@{thing}{"/" + run if run else ""}.{name}'


class Building:
    def __init__(self, name, data):
        self.name, self.data, self.things, self.unclear = name, data, data['things'], []
        self.expected = data.get('expected') or []
        # What the building has not, and what it has but the file does not describe
        self.absent = [*(data.get('has_none') or []), *(data.get('left_out') or [])]
        self.emitters = [thing for thing, item in self.things.items() if item.get('element') == 'emitter']
        # component -> [(thing, its runs)]. A component without runs has the run None, or the services if it is calculated once for each
        self.places = {}
        for thing, item in self.things.items():
            for component, runs in (item.get('runs') or {}).items():
                every = list(component_of(component).data.get('runs') or {}) or [None]
                self.places.setdefault(component, []).append((thing, every if runs == 'all' else listed(runs)))

    @classmethod
    def load(cls, path):
        return cls(path.stem, read_yaml(path))

    def words_left_out(self):
        """Words that other words of the building ask for. Without them a link silently does not count, or two do."""
        for thing, item in self.things.items():
            words, above = set(listed(item.get('words'))), self.things.get(item.get('part_of') if isinstance(item.get('part_of'), str) else None, {})
            if 'generation-control' in (item.get('runs') or {}):
                for service, word in (('heating', 'heats-rooms'), ('hot-water', 'makes-hot-water')):
                    here = words | set(listed((item.get('words_for') or {}).get(service)))
                    if word in here and len(here & {'in-a-cascade', 'not-in-a-cascade'}) != 1:
                        yield f'{thing}: for {service} it has one of the words in-a-cascade and not-in-a-cascade'
            if {'generation-control', 'tank-totals'} & set(above.get('runs') or {}):
                wanted = words & ({'heats-rooms', 'makes-hot-water', 'burns-wood'} if 'generation-control' in above['runs'] else {'burns-wood'})
                yield from (f'{item["part_of"]}: {word} is missing, and {thing} has it' for word in sorted(wanted - set(listed(above.get('words')))))
            if 'solar-loop' in (item.get('runs') or {}):        # the sun warms one tank for both services, and nothing else says so of the loop
                both = {'heats-rooms', 'makes-hot-water'}
                for tank in listed(item.get('with')):
                    if tank in self.running('tank-totals') and both <= set(listed(self.things[tank].get('words'))):
                        yield from (f'{thing}: {word} is missing, and {tank} has it' for word in sorted(both - words))
        # the meaning of the word in arrangements.yaml: without solar air it is true of every generation
        if self.running('energy-use-of-a-zone-or-building') and not any(name.startswith('solar-air') for name in self.places):
            for thing in self.running('generation-totals'):
                if 'one-group' in self.says(thing, 'heating') and 'not-for-solar-air' not in self.says(thing, 'heating'):
                    yield f'{thing}: not-for-solar-air is missing, and there is no solar air'

    def faults(self):
        """What is wrong with the file itself."""
        found = []
        for thing, item in self.things.items():
            found += [f'{thing}: {other} is no thing of this building' for key in ('part_of', 'with', 'after') for other in listed(item.get(key)) if other not in self.things]
            if item.get('element', 'emitter') != 'emitter':
                found.append(f'{thing}: element: only emitter is known')
            words = listed(item.get('words')) + [w for service, more in (item.get('words_for') or {}).items() for w in listed(more)]
            found += [f'{thing}: {word} is not in arrangements.yaml' for word in words if word not in known_words()]
            found += [f'{thing}: {word} holds for a pair: `with` says it' for word in words if word in OF_A_PAIR]
            found += [f'{thing}: words_for: {service} is no service' for service in item.get('words_for') or {} if service not in SERVICES]
            for component, runs in (item.get('runs') or {}).items():
                known = component_of(component).data.get('runs') or SERVICES
                if runs != 'all' and not (listed(runs) and set(listed(runs)) <= set(known)):
                    found.append(f'{thing}: {component}: the runs are {", ".join(known)}')
        found += self.words_left_out()
        for item in self.expected:
            label = item.get('input', '?')
            for one in [*spread(label), *(a for a in [*listed(item.get('from')), *listed(item.get('zero'))] if a not in ('nothing', 'without-effect'))]:
                at = ADDRESS.fullmatch(one)
                if not at or (at['thing'], at['run']) not in {(one, run) for thing, runs in self.places.get(at['component'], []) for one in self.each(thing, at['component'], at['name']) for run in runs}:
                    found.append(f'{label}: {one} is no calculation of this building')
                    continue
                data = component_of(at['component']).data
                if at['name'] not in ({**data['inputs'], **(data.get('state') or {})} if one in spread(label) else data['outputs']):
                    found.append(f'{label}: {at["component"]} has no {"input" if one in spread(label) else "output"} {at["name"]}')
            if not listed(item.get('from')):
                found.append(f'{label}: from is a list of sources, nothing or without-effect')
            if not item.get('page'):
                found.append(f'{label}: no page')
            if item.get('no_link') and (not item.get('because') or set(listed(item.get('from'))) & {'nothing', 'without-effect'}):
                found.append(f'{label}: no_link: from is the source that the page gives, and because says why no link leads to it')
        for item in self.absent:
            names = listed(item.get('components'))
            found += [f'{name}: has_none and left_out name it, and it runs here' for name in names if name in self.places]
            found += [f'{name}: has_none and left_out name it, and there is no such component' for name in names if not (ROOT / 'components' / f'{name}.yaml').exists()]
            if not names or not item.get('because') or not item.get('page'):
                found.append(f'has_none and left_out: {", ".join(names) or "?"}: components, page and because')
        return found

    def each(self, thing, component, name):
        """The things that a value calculated for `thing` belongs to: the emitters of the building if it has one for each of them, or else `thing`."""
        data = component_of(component).data
        item = next((data[section][name] for section in ('inputs', 'state', 'equations') if name in (data.get(section) or {})), {})
        mine = [e for e in self.emitters if thing in self.above(e)] if item.get('per') == 'emitter' and 'hot water' not in str(data['indexes']['emitter']) else []
        return mine or [thing]

    def pair(self, word, thing, other):
        """Whether an emitter is on a network, or a loop of collectors warms a tank. Without emitters a building has one network for all."""
        if word == 'loop-of-this-tank':
            return bool(set(self.tanks_of(thing)) & set(self.tanks_of(other)))
        if word in BELONGS:         # candidates() asks it of the calculation itself, and not of a heater in it
            return True
        if thing in self.running(AIR_UNIT):         # these pipes go to the coils of a unit (sheet 8.11), and not to emitters
            return False
        if other not in self.emitters or not listed(self.things[other].get('with')):
            return True
        return self.on(other, thing)

    def on(self, emitter, network):
        """Whether an emitter gives its heat through this network, or through one that these shared pipes feed."""
        own = listed(self.things[emitter].get('with'))
        return network in own or any(network in listed(self.things[n].get('with')) or n in listed(self.things[network].get('with')) for n in own)

    def belongs(self, word, thing, other):
        """Whether a result of `other` belongs to `thing`: it is the thing itself, a part of it, or named beside it. What stands beside something larger does not count."""
        if other == thing or word == 'for-the-same-whole':
            return other == thing
        if word == 'outer-face-of-this-space':        # what stands beside the space lies between it and the rooms
            return thing in self.above(other)
        beside = other in listed(self.things[thing].get('with')) or thing in listed(self.things[other].get('with'))
        # a result for something larger, such as the shared pipes, holds for a part of it, but is no part of a zone
        return beside or thing in self.above(other) or word != 'part-of-this-whole' and other in self.above(thing)

    def reach(self, thing, source, item, words):
        """The things whose results an input could take. A sum, or a list of all sources, over other things takes every one that the building has, unless a word says what belongs."""
        how = (item.get('collect') or {}).get('sum')
        if BELONGS & set(words):
            return list(self.things)
        if (how or item.get('take') == 'all') and not {thing, *self.above(thing)} & {t for t, _ in self.places.get(source, [])}:
            return list(self.things)
        return self.near(thing)

    def joined(self, one, other, component=None):
        """Whether two things stand for the same element of a list: the same thing, one a part of the other, or a network and what stands on it. The network of an air handling unit is always an element of its own."""
        if one == other:
            return True
        if {one, other} & self.running(AIR_UNIT):
            return False
        # a solar tank with a coil for the rooms and its boiler, which heats the rooms itself with what the coil leaves: two heaters of a cascade
        coil, second = [{t for t in (one, other) if word in listed(self.things[t].get('words'))} for word in ('coil-for-the-rooms', 'heater-before-this-one')]
        if component == 'heat-of-several-heaters' and coil and second - coil:
            return False
        return one in self.above(other) or other in self.above(one) or other in self.on_network(one) or one in self.on_network(other)

    def has_pipes(self, thing):
        """Whether a thing is a network. Rooms or a generation that also calculate their pipes are none."""
        return any('pipes' in component for component in self.things[thing].get('runs') or {}) and thing not in self.running(ROOMS) | self.running(GENERATION)

    def on_network(self, network):
        """The emitters that a network heats. If the file describes none, the rooms or networks named beside it."""
        emitters = [e for e in self.emitters if network in listed(self.things[e].get('with'))]
        if emitters or not self.has_pipes(network):
            return emitters
        beside = [t for t, item in self.things.items() if t in listed(self.things[network].get('with')) or network in listed(item.get('with'))]
        return [t for t in beside if t not in {*self.above(network), *self.emitters, *self.running(AIR_UNIT), *self.running(GENERATION)}]

    def half_served(self, thing, served):
        """What stands on this network, or is an emitter of these rooms, and has no result yet while something beside it has one. Then the first source is right for a part only."""
        parts = self.on_network(thing) or [e for e in self.emitters if thing in self.above(e)]
        if any(self.joined(thing, one) and one not in parts for one in served) or not set(parts) & set(served):
            return []
        return [part for part in parts if not any(self.joined(part, one) for one in served)]

    def above(self, thing):
        """The things that this one is part of, and those that they are part of. The nearest first."""
        found = []
        for one in listed(self.things[thing].get('part_of')):
            found += [t for t in (one, *self.above(one)) if t not in found]
        return found

    def near(self, thing):
        """The things of which a result can be meant: itself, what it is part of, what is part of it, and what stands beside it or beside what it is part of."""
        mine = [thing, *self.above(thing)]
        beside = [t for one in mine for t, item in self.things.items() if t in listed(self.things[one].get('with')) or one in listed(item.get('with'))]
        return list(dict.fromkeys([*mine, *(t for t in self.things if thing in self.above(t)), *beside]))

    def says(self, thing, service):
        """The words that are true of a thing for a service. What is true of the building is true of all in it."""
        words = set()
        for one in dict.fromkeys((thing, *self.above(thing), *self.tanks_of(thing))):
            item = self.things[one]
            said = set(listed(item.get('words'))) | set(listed((item.get('words_for') or {}).get(service)))
            words |= said if one in (thing, 'building') else said & (OF_THE_TANK if one in self.running('tank-totals') else OF_THE_GENERATION)
        return words

    def tanks_of(self, thing):
        """The tank that a thing is, is part of, or stands beside, as solar collectors do."""
        beside = [] if thing in self.running('tank-totals') else [t for t in listed(self.things[thing].get('with')) if self.above(t) == self.above(thing)]
        return [t for t in (thing, *self.above(thing), *beside) if t in self.running('tank-totals')]

    def only_service(self, thing):
        """The service of a tank that has one, and of what runs for that tank. The run `heating` of a tank for hot water is no service."""
        tanks = self.tanks_of(thing)
        mine = [service for service, word in SERVICES.items() if tanks and word in listed(self.things[tanks[0]].get('words'))]
        return mine[0] if len(mine) == 1 else None

    def service(self, thing, component, *names):
        """The service of a link: that of a tank with one, or what the names say."""
        mine = self.only_service(thing)
        return (mine if component in OF_ONE_TANK else None) or service_of(*names) or mine

    def serving(self, thing, service):
        """Whether a heater or tank has a service. Of anything else the question makes no sense."""
        words = set(listed(self.things[thing].get('words')))
        return service is None or not words & set(SERVICES.values()) or SERVICES[service] in words

    def true(self, words, thing, other, service, run, label):
        """Whether the words hold for a link of `thing` to a result of `other`."""
        tank_asks = thing in self.above(other) and other != thing
        for word in words:
            if word in OF_A_PAIR:
                if not self.pair(word, thing, other):
                    return False
                continue
            if word == 'run-of-the-main-heater':        # the run says it
                if run != ('base' if 'backup-in-the-tank' in self.says(thing, service) else 'heating'):
                    return False
                continue
            asked = other if word in OF_THE_HEATER and tank_asks or word in OF_THE_COILS and not self.has_pipes(thing) else thing
            only_for = [s for s, more in (self.things[asked].get('words_for') or {}).items() if word in listed(more)]
            if service is None and only_for:
                self.unclear.append(f'{label}: {word} is true for {", ".join(only_for)} only, and nothing says for which service this link is')
            if word not in self.says(asked, service):
                return False
        return True

    def candidates(self, component, thing, run, name, item):
        """[(position of the link, address, thing, whether that thing has the service)] of every result that the fields of the input allow."""
        found, label = [], address(component.id, thing, run, name)
        given = item.get('only_with') or []
        for position, link in enumerate(listed(item['from'])):
            source, _, output = link.partition('.')
            output = output or name
            if run and not serves(item, name, source, output, run):
                continue
            words = listed(given.get(link)) if isinstance(given, dict) else listed(given)
            wanted = [(run_there(item, r, run), more) for r, more in runs_of(item, source)]
            before = listed(self.things[thing].get('after')) if 'heater-before-this-one' in words else None
            if before is not None:
                near = [t for one in before for t in (one, *self.above(one)) if t not in self.above(thing) or t in self.running('tank-totals')]
            else:
                near = self.reach(thing, source, item, words)
            for other, runs in self.places.get(source, []):
                if other not in near:
                    continue
                if not component_of(source).data.get('runs'):
                    # once in all, or once for each service: then that of this service, if the names say which
                    service = self.service(thing, component.id, run, output, name)
                    named = [(r, more) for r, more in wanted if r in runs]
                    meant = named or [(r, []) for r in ([service] if service in runs else runs)]
                else:
                    meant = [(r, []) for r in runs] if (item.get('collect') or {}).get('sum') == 'run' else [(r, more) for r, more in wanted if r in runs]
                for theirs, more in meant:
                    service = self.service(thing, component.id, run, theirs, output, name)
                    if run is None and item.get('serves') and not serves(item, name, source, output, service):
                        continue
                    # In a list the words are asked of each element
                    asked = other if item.get('per') and thing in self.above(other) else thing
                    for one in self.each(other, source, output):
                        if one in self.emitters and one != thing and thing in self.emitters:
                            continue
                        if all(self.belongs(w, thing, one) for w in words if w in BELONGS) and self.true([*words, *more], asked, one, service, run, label):
                            found.append((position, address(source, one, theirs, output), one, self.serving(one, service)))
        return found

    def running(self, component):
        return {thing for thing, item in self.things.items() if component in (item.get('runs') or {})}

    def follow(self, component, thing, run, name, item):
        """The addresses that the input takes. More than one is a list or a sum, or a double source."""
        found, label = self.candidates(component, thing, run, name, item), address(component.id, thing, run, name)
        if item.get('take') == 'all':
            # a tank gives 0 for a service that it does not have, which changes no sum
            return [a for _, a, _, has in found if has or not item.get('per')]
        if item.get('per') or set(item.get('collect') or {}) - {'own'}:
            # Of each element the first link that holds counts. Results of one link are elements side by side. A later link adds an element only for a thing that
            # is not the same element as one that already has its result, such as a heater in its tank or the rooms on their network: joined() says it. If that result is only for a part of it, nobody can say. A heater without the service is none
            chosen, served = [], []
            for position in sorted({p for p, *_ in found}):
                here = [(a, t) for p, a, t, has in found if p == position and has]
                more = [(a, t) for a, t in here if not any(self.joined(t, other, component.id) for other in served)]
                for a, t in here:
                    if without := self.half_served(t, served):
                        self.unclear.append(f'{label}: {a} holds for {", ".join(without)} too, and an earlier source, {" and ".join(chosen)}, only for a part. Say with only_with which one counts')
                chosen += [a for a, _ in more]
                served += [t for _, t in more]
            return list(dict.fromkeys(chosen))
        first = [(a, t) for p, a, t, _ in found if p == found[0][0] or item.get('take') != 'one']
        for near in (thing, *self.above(thing)):
            if own := [a for a, t in first if t == near]:
                return own
        return [a for a, _ in first]

    def links(self, only=None):
        """(address of the input, its declaration, what it takes) for every input that names a source, or for those of one component."""
        for name, places in self.places.items():
            if only not in (None, name):
                continue
            component = component_of(name)
            for thing, runs in places:
                for run in runs:
                    for section in ('inputs', 'state'):
                        for key, item in (component.data.get(section) or {}).items():
                            if item.get('from'):
                                for one in self.each(thing, name, key):
                                    yield address(name, one, run, key), item, self.follow(component, one, run, key, item)

    def choice(self, item):
        """Whether an input leaves a choice in this building: more than one of its calculations could be meant, or a word decides."""
        places = {(link.partition('.')[0], link, thing) for link in listed(item['from']) for thing, _ in self.places.get(link.partition('.')[0], [])}
        return bool(places) and (len(places) > 1 or 'only_with' in item)

    def compare(self, only=None):
        """(faults, number of links with a written source, links with a choice and none)."""
        rows = {label: (item, found) for label, item, found in self.links(only)}
        faults, right, idle = list(dict.fromkeys(self.unclear)), {}, set()
        for item in [{**item, 'input': one} for item in self.expected for one in spread(item['input']) if only is None or one.startswith(f'{only}@')]:
            if item['from'] == 'without-effect':
                idle.add(item['input'])
                continue
            right[item['input']] = [a for a in listed(item['from']) if a != 'nothing']
            if item['input'] not in rows:
                faults.append(f'{item["input"]}: the input names no source, and p. {item["page"]} gives {" and ".join(listed(item["from"]))}')
                continue
            found = [a for a in rows[item['input']][1] if a not in listed(item.get('zero'))]
            if item.get('no_link'):
                faults += [f'{item["input"]}: no_link, and the link gives {" and ".join(found)}'] if found else []
                continue
            if sorted(found) == sorted(right[item['input']]):
                continue
            kind = 'missing' if not set(found) - set(right[item['input']]) else 'double' if right[item['input']] and set(right[item['input']]) < set(found) else 'wrong'
            faults.append(f'{item["input"]}: {kind} source\n      takes  {" and ".join(found) or "nothing"}\n      p. {item["page"]}: {" and ".join(right[item["input"]]) or "nothing"}'
                          + (f'. {item["because"]}' if item.get('because') else ''))
        several = [label for label, (item, found) in rows.items() if len(found) > 1 and label not in {*right, *idle}
                   and not (item.get('per') or item.get('collect') or item.get('take') == 'all')]
        faults += [f'{label}: double source: {" and ".join(rows[label][1])}' for label in several]
        return faults, len(right), [label for label, (item, _) in rows.items() if label not in {*right, *idle} and self.choice(item)]

    def without_source(self):
        """{address: (declaration, what could give it and runs here)} for each input that takes nothing, if the file does not say why. Runs that lack the same are one address.

        A value of the hour before counts too if it is energy: without a source it keeps its first value all year."""
        said, runs, inputs = {one for item in self.expected for one in spread(item['input'])}, {}, {}
        absent = {name for item in self.absent for name in listed(item['components'])}
        for label, item, found in self.links():
            if item.get('step') == 'run' and self.earlier_run(label, item):
                continue
            if not found and ('initial' not in item or is_energy(item)) and label not in said and not {link.partition('.')[0] for link in listed(item['from'])} <= absent:
                at = ADDRESS.fullmatch(label)
                runs.setdefault((at['component'], at['thing'], at['name']), (item, []))[1].append(at['run'])
        for (component, thing, name), (item, those) in runs.items():
            here = [link for link in listed(item['from']) if link.partition('.')[0] in self.places]
            inputs[address(component, thing, '|'.join(filter(None, those)) or None, name)] = item, here
        return inputs

    def earlier_run(self, label, item):
        """Whether an input with `step: run` has a run to take its value from: the last one made, whatever its name."""
        at = ADDRESS.fullmatch(label)
        links = [(link, *link.partition('.')[::2]) for link in listed(item['from'])]
        return any(thing in self.near(at['thing']) for _, source, output in links if not at['run'] or serves(item, at['name'], source, output or at['name'], at['run'])
                   for thing, _ in self.places.get(source, []))

    def energy_from_nowhere(self):
        """The energy among them, as faults."""
        if self.data.get('links_only'):
            return []
        return [f'{label}: energy from nowhere\n      ' + (f'these run here, but the link, a word or `with` keeps them out: {", ".join(here)}' if here else f'not run here: {", ".join(listed(item["from"]))}')
                for label, (item, here) in self.without_source().items() if is_energy(item)]

    def questions(self):
        """The inputs that leave a choice, and what the building calculates in the same unit. Nothing about the links."""
        lines = [f'# {self.data["title"]}', '', self.data.get('about', ''), '', '## Things', '']
        for thing, item in self.things.items():
            part = f', part of {", ".join(listed(item["part_of"]))}' if item.get('part_of') else ''
            lines.append(f'- **{thing}**{part}{", after " + ", ".join(listed(item["after"])) if item.get("after") else ""}: {item.get("is", "")}')
        lines += ['', '## Inputs', '']
        units, runs = {}, {}
        for label, item, _ in self.links():
            at = ADDRESS.fullmatch(label)
            own = {link.partition('.')[0] for link in listed(item['from'])} == {at['component']}
            if self.choice(item) and not own:
                runs.setdefault((item['unit'], f'{at["component"]}@{at["thing"]}', at['name']), (item, []))[1].append(at['run'])
        for (unit, where, name), (item, those) in runs.items():
            label = f'{where}{"/" + "|".join(those) if those != [None] else ""}.{name}'
            units.setdefault(unit, []).append(f'- `{label}`{" (a list)" if item.get("per") else ""}: {plain(item["meaning"])}')
        for unit, inputs in units.items():
            lines += [f'### In {unit}', '', *inputs, '', 'Results in this unit:', '']
            for name, places in self.places.items():
                component = component_of(name)
                for output in component.data['outputs']:
                    # an input that is handed over has a meaning too
                    declared = {**component.data['inputs'], **(component.data.get('state') or {}), **component.data['equations']}[output]
                    if declared.get('unit') == unit:
                        where = ', '.join(f'@{thing}' + (f'/{"|".join(runs)}' if runs != [None] else '') for at, runs in places for thing in self.each(at, name, output))
                        lines.append(f'- `{name}.{output}` {where}: {plain(declared.get("meaning", ""))}')
            lines.append('')
        return '\n'.join(lines)


def is_energy(item):
    """Whether an input is energy or power that a component calculates during the year. The rest is data: tables, nominal powers, areas."""
    return item['unit'] in ENERGY and any(component_of(link.partition('.')[0]).data['how_often']['is'] != 'once' for link in listed(item['from']))


def plain(meaning):
    """The first sentence of a meaning, if it names no component and no link."""
    first = re.split(r'(?<!\bp)(?<!\bpp)(?<!\bEq)(?<!\bEqs)\. (?=[A-Z0-9])', meaning)[0]
    return '; '.join(part for part in first.split('; ') if not re.search(r'\blinks?\b|\b[a-z]+(-[a-z]+){1,}\b(?= gives)', part))


def buildings(part=''):
    return [Building.load(path) for path in sorted((ROOT / 'buildings').glob('*.yaml')) if part in path.stem]


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('building', nargs='?', default='')
    for flag in ('open', 'nothing', 'all', 'questions'):
        parser.add_argument(f'--{flag}', action='store_true')
    asked = parser.parse_args()
    chosen, wrong = buildings(asked.building), 0
    if not chosen:
        sys.exit(f'no building has {asked.building} in its name')
    for building in chosen:
        if asked.questions:
            print(building.questions())
            continue
        faults = building.faults()
        checked, without, empty = 0, [], {}
        if not faults:
            if asked.all:
                for label, _, found in building.links():
                    print(f'  {label}: {" and ".join(found) or "nothing"}')
            faults, checked, without = building.compare()
            faults, empty = faults + building.energy_from_nowhere(), building.without_source()
        wrong += len(faults)
        data = {label: item for label, (item, _) in empty.items() if not is_energy(item)}
        lacks = sum('no_link' in item for item in building.expected)
        print(f'{building.name}: {checked} links checked, {len(faults)} wrong, {len(without)} with a choice and no written source, {len(data)} of data without a source' + (f', {lacks} known to lack a link' if lacks else ''))
        print(''.join(f'  {fault}\n' for fault in faults) + ''.join(f'  open: {label}\n' for label in without if asked.open), end='')
        for label, item in data.items() if asked.nothing else []:
            print(f'  nothing: {label} ({item["unit"]}): {", ".join(listed(item["from"]))}')
    sys.exit(bool(wrong))


if __name__ == '__main__':
    main()
