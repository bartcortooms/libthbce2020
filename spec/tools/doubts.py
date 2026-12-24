"""Where a choice could reasonably change: write DOUBTS.md from the `doubt` of the readings, questions.yaml, year/effects.json and year/effects-doubts.json.

    python3 spec/tools/doubts.py            write spec/DOUBTS.md
    python3 spec/tools/doubts.py --check    fail if it is out of date

PROCESS.md explains `doubt` and questions.yaml. option_effects.py measures the effects.
"""
import json
import re
import sys
from pathlib import Path

from thspec import read_yaml

SPEC = Path(__file__).resolve().parent.parent

# The sign of a doubt, the level that follows from it, and what it means. PROCESS.md has the full rule.
SIGNS = {
    'second-reader': ('high', 'a second reader chose otherwise, or we call our own choice uncertain'),
    'probable-misprint': ('high', 'we follow the print, but something else was probably meant'),
    'conflict': ('high', 'another passage in force says otherwise about the same thing, and at most one says what we follow'),
    'judged-again': ('medium', 'it was a high doubt, and a judge who saw only the pages chose as we do, at least 80 % sure'),
    'outvoted': ('medium', 'one passage in force says otherwise about the same thing, two or more say what we follow'),
    'medium-confidence': ('medium', 'we state medium confidence ourselves'),
    'inferred-both-ways': ('medium', 'no passage says it directly, and one elsewhere points the other way'),
    'other-document': ('medium', 'only the method of 2012 or the preparatory report of 2019 points to an answer, and to the other one'),
}
# The results in year/effects.json, in the order in which they are shown
RESULTS = {'Bbio': 'Bbio', 'Cep-element': 'Cep', 'Cep-heat-pump': 'Cep with a heat pump for hot water', 'DH': 'DH',
           'Cep-stove': 'Cep with a stove and solar hot water', 'DH-stove': 'DH with a stove and solar hot water'}
# Those in year/effects-doubts.json
OTHERS = {'Cep-cooled': 'Cep of a cooled home', 'DH-cooled': 'DH of a cooled home', 'Cep-buffer': 'Cep with a tank for the heating', 'DH-buffer': 'DH with a tank for the heating',
          'Cep-flats': 'Cep of flats', 'DH-flats': 'DH of flats', 'DH-flats-second': 'DH of the second group of flats', 'Bbio-office': 'Bbio of an office', 'DH-office': 'DH of an office', 'Cep-office': 'Cep of an office',
          'Cep-boiler': 'Cep with a boiler', 'Cep-reversible': 'Cep with a reversible heat pump', 'Cep-solar-tank': 'Cep with a solar tank'}
MOST = 20           # so many doubts at most in the first table
CLEAR = 0.01        # a change of a result by this share or more counts as clear


def line(text):
    return ' '.join(str(text).split())


# --- What check.py asks --------------------------------------------------------------------------------------------
def doubt_faults(name, readings):
    """What is wrong with the `doubt` of the readings of one component."""
    faults = []
    for key, reading in readings.items():
        doubt, label = reading.get('doubt'), f'{name}: {key}: doubt'
        if doubt is None:
            continue
        if not isinstance(doubt, dict) or set(doubt) != {'level', 'sign', 'would_choose', 'against'}:
            faults.append(f'{label} has level, sign, would_choose and against, and nothing else')
            continue
        if doubt['sign'] not in SIGNS:
            faults.append(f'{label}: the sign is one of {", ".join(SIGNS)}')
        elif doubt['level'] != SIGNS[doubt['sign']][0]:
            faults.append(f"{label}: the sign {doubt['sign']} has the level {SIGNS[doubt['sign']][0]}")
        if doubt['would_choose'] not in reading['options']:
            faults.append(f"{label}: there is no option {doubt['would_choose']}")
        elif doubt['would_choose'] == reading['chosen']:
            faults.append(f'{label}: would_choose is the option that is chosen already')
        elif reading['options'][doubt['would_choose']].get('effect') == 'none':
            faults.append(f"{label}: {doubt['would_choose']} gives the same results, so there is nothing to doubt")
        if not str(doubt['against'] or '').strip():
            faults.append(f'{label}: against names the evidence')
    return faults


def question_faults(questions, readings):
    """What is wrong with questions.yaml. `readings` holds the readings of every component by its name."""
    faults, seen = [], {}
    for name, item in questions.items():
        label = f'questions.yaml: {name}'
        if not isinstance(item, dict) or set(item) != {'question', 'answers', 'follows', 'members'}:
            faults.append(f'{label} has question, answers, follows and members')
            continue
        answers, follows, members = item['answers'], item['follows'], item['members']
        if follows not in answers:
            faults.append(f'{label}: follows is one of its answers')
        if len(answers) < 2 or not members:
            faults.append(f'{label} needs two answers and a member')
        for member, options in members.items():
            component, _, key = member.partition('.')
            reading = readings.get(component, {}).get(key)
            if reading is None:
                faults.append(f'{label}: there is no reading {member}')
                continue
            if member in seen:
                faults.append(f'{label}: {member} is in {seen[member]} already')
            seen[member] = name
            given = {answer: option for answer, option in options.items() if answer != 'otherwise'}
            faults += [f'{label}: {member}: there is no answer {answer}' for answer in given if answer not in answers]
            faults += [f'{label}: {member}: there is no option {option}' for option in given.values() if option not in reading['options']]
            agrees, reason = given.get(follows) == reading['chosen'], str(options.get('otherwise') or '').strip()
            if not agrees and not reason:
                faults.append(f"{label}: {member} chooses {reading['chosen']}, not {given.get(follows)} as the question does: change them together, or say why under `otherwise`")
            if agrees and 'otherwise' in options:
                faults.append(f'{label}: {member} chooses as the question does: leave out `otherwise`')
    return faults


def load_questions():
    path = SPEC / 'questions.yaml'
    return (read_yaml(path) or {}) if path.exists() else {}


def load_components():
    return {path.stem: read_yaml(path) for path in sorted((SPEC / 'components').glob('*.yaml'))}


def all_faults():
    """The faults of questions.yaml with the components as they are now."""
    return question_faults(load_questions(), {name: data.get('readings') or {} for name, data in load_components().items()})


# --- The effect ----------------------------------------------------------------------------------------------------
class Effects:
    """What year/effects.json says about an option or an answer, in words and as a share of the result."""

    def __init__(self, data, components, others=None):
        self.files, self.components = [data, *([others] if others else [])], components
        self.data = {**data, **{part: {**data[part]} for part in ('results', 'options', 'answers')}}
        for part in ('options', 'answers', 'results') if others else ():
            for name, found in others[part].items():
                self.data[part][name] = {**self.data[part].get(name, {}), **found}

    def old(self, names, results=None):
        """Of these components, those that have another version than when they were measured. With `results`, only as far as these were measured."""
        return list(dict.fromkeys(f"{n} {file['versions'][n]}" for file in self.files if results is None or set(results) & set(file['results'])
                                  for n in sorted(set(names)) if n in file['versions'] and n in self.components and file['versions'][n] != self.components[n]['version']))

    def share(self, found):
        """The largest change as a share of the result, or None if nothing was measured or the calculation stops."""
        sizes = [abs(change) / self.data['results'][result][house] for result, houses in (found or {}).items()
                 for house, change in houses.items() if not isinstance(change, str)]
        stops = any(change == 'no-result' for houses in (found or {}).values() for change in houses.values())
        return None if not sizes and (stops or not found) else max(sizes, default=0)

    def words(self, found, names):
        """One sentence about a measurement: the first house, and another house if it changes more."""
        parts, quiet, stops = [], [], []
        for result, name in {**RESULTS, **OTHERS}.items():
            houses = found.get(result)
            if houses is None or result in OTHERS and set(houses.values()) == {'not-reached'}:
                continue
            first = houses.get('base')
            numbers = {house: change for house, change in houses.items() if not isinstance(change, str)}
            if 'no-result' in houses.values():
                stops.append(name)
            if not numbers or max(map(abs, numbers.values())) < 0.005:
                if 'no-result' not in houses.values():
                    quiet.append(name)
                continue
            total = self.data['results'][result]
            text = f"{name} {signed(first)} on {total['base']:.0f}" if not isinstance(first, str) else name
            house = max(numbers, key=lambda h: abs(numbers[h]) / total[h])
            if house != 'base' and abs(numbers[house]) >= 0.005 and (isinstance(first, str) or abs(numbers[house]) > 1.5 * abs(first)):
                text += f" ({signed(numbers[house])} on {total[house]:.0f} in the house {house})"
            parts.append(text)
        sentences = ['; '.join(parts)] if parts else []
        if quiet:
            reached = any(change != 'not-reached' for name in found for change in found[name].values())
            sentences.append(f"no change in {', '.join(quiet)}" if reached else 'measured, but our houses never come where it matters')
        if stops:
            sentences.append(f"the calculation stops ({', '.join(stops)})")
        old = self.old(names, found)
        if old:
            sentences.append(f"measured with {', '.join(old)}, which has changed since")
        text = '. '.join(s[0].upper() + s[1:] if i else s for i, s in enumerate(sentences))
        return text[0].upper() + text[1:] + '.'

    def largest(self, found):
        """The largest change as a share of its result, in words."""
        _, result, house = max((abs(change) / self.data['results'][result][house], result, house) for result, houses in found.items() for house, change in houses.items() if not isinstance(change, str))
        total, change = self.data['results'][result][house], found[result][house]
        share = f'{100 * change / total:+.{0 if abs(change / total) >= 0.1 else 1}f}'.replace('-', '−')
        return f"{ {**RESULTS, **OTHERS}[result]}{f' in the house {house}' if house != 'base' else ''}: {signed(change)} on {total:.0f} ({share} %)".lstrip()

    def of_option(self, component, key, option):
        """(share of the result or None, the words)."""
        found = self.data['options'].get(f'{component}.{key}={option}')
        if found:
            return self.share(found), self.words(found, [component])
        item = self.components[component]['readings'][key]['options'][option]
        if item.get('sets') or item.get('effect') == 'as-printed':
            return None, 'Not measured: our buildings do not have this.'
        if item.get('effect') == 'elsewhere':
            places = [item['in']] if isinstance(item['in'], str) else item['in']
            if places == ['caller']:
                return None, 'No number: this is about an input. The difference lies in what the project or the program gives.'
            places = [self.components[p]['title'].strip() if p in self.components else 'what the project or the program gives' for p in places]
            return None, f"Not calculated: the difference lies elsewhere ({'; '.join(map(line, places))})."
        return None, 'Not calculated: this option has no formula. Its effect is unknown, not zero.'

    def of_answer(self, name, answer, members):
        found = self.data['answers'].get(f'{name}={answer}')
        if found:
            return self.share(found), self.words(found, [m.split('.')[0] for m in members])
        return None, None


def signed(number):
    return '0' if abs(number) < 0.005 else f'{number:+.2f}'.replace('-', '−') if abs(number) < 10 else f'{number:+.0f}'.replace('-', '−')


# --- The page ------------------------------------------------------------------------------------------------------
HEAD = """# Where our choice could reasonably change

The official text of Th-BCE 2020 leaves questions open. We chose an answer to each. This page lists the choices for which there is **real evidence for another answer**, the most important first. The last section has the choices without such evidence that change a result most. Use it to decide what to change when new evidence arrives, for example about the official engine.

- **A doubt is about the evidence, not about the size of the effect.** The two are shown apart.
- **The effect** is the change in the yearly results of invented houses when only this answer changes. It says where an answer matters, never which answer is right. Bbio is the need for heating, cooling and light in points, Cep the use of primary energy in kWh/m², DH the discomfort in summer in degree-hours. “Cep +0.09 on 81” means that a Cep of 81 becomes 81.09.
- **Not measured** means that our buildings do not have the equipment. **Not calculated** means that no formula exists for that answer. Neither means that there is no effect.
- **Nothing here is measured against the official engine or against any other program**, our own library included. Every number compares this specification with itself, with one answer changed.
- **A reader or judge** is an AI agent that saw only the official pages. All are language models of one family.
- **Changes together** names the readings that rest on the same question. The effect is then that of all of them, as far as our houses use them and they have a formula.

This file is written by `tools/doubts.py`. Change the component, [questions.yaml](questions.yaml) or the measurement, not this file. [PROCESS.md](PROCESS.md#doubt) has the rule for the levels.
"""


def items(components, questions, effects):
    """One entry for each question with a doubt in it and for each other reading with a doubt."""
    member_of, found = {m: name for name, q in questions.items() for m in q['members']}, []
    doubts = {f'{c}.{k}': r['doubt'] for c, data in components.items() for k, r in (data.get('readings') or {}).items() if r.get('doubt')}
    for name, item in questions.items():
        mine = {m: doubts[m] for m in item['members'] if m in doubts}
        if not mine:
            continue
        # The strongest doubt speaks for the question, and the answer it points to
        lead = min(mine, key=lambda m: list(SIGNS).index(mine[m]['sign']))
        other = next((a for a, option in item['members'][lead].items() if option == mine[lead]['would_choose'] and a not in (item['follows'], 'otherwise')), None)
        size, words = effects.of_answer(name, other, item['members']) if other else (None, None)
        numbers = effects.data['answers'].get(f'{name}={other}')
        if words is None:
            size, words = effects.of_option(*lead.split('.'), mine[lead]['would_choose'])
            numbers = effects.data['options'].get(f"{lead}={mine[lead]['would_choose']}")
            words += ' This is the effect of one of the places below alone.' if size is not None and len(item['members']) > 1 else ''
        component, key = lead.split('.')
        found.append({'question': item['question'], 'follows': item['answers'][item['follows']],
                      'other': item['answers'][other] if other else components[component]['readings'][key]['options'][mine[lead]['would_choose']]['says'],
                      'doubt': mine[lead], 'size': size, 'effect': words, 'lead': lead, 'name': name, 'members': list(item['members']),
                      'numbers': numbers, 'answer': f'{name}={other}' if other else None})
    for member, doubt in doubts.items():
        if member in member_of:
            continue
        component, key = member.split('.')
        reading = components[component]['readings'][key]
        size, words = effects.of_option(component, key, doubt['would_choose'])
        found.append({'question': reading['question'], 'follows': reading['options'][reading['chosen']]['says'],
                      'other': reading['options'][doubt['would_choose']]['says'], 'doubt': doubt, 'size': size, 'effect': words, 'lead': member,
                      'numbers': effects.data['options'].get(f"{member}={doubt['would_choose']}"), 'members': [member], 'with': reading['options'][doubt['would_choose']].get('with')})
    return sorted(found, key=lambda i: (-(i['size'] or 0), list(SIGNS).index(i['doubt']['sign']), i['lead']))


def measured_for(components, questions):
    """({component.reading=option}, {question=answer}) that this page asks for."""
    empty = {'versions': {}, 'results': {}, 'options': {}, 'answers': {}}
    found = items(components, questions, Effects(empty, components))
    return {f"{i['lead']}={i['doubt']['would_choose']}" for i in found}, {i['answer'] for i in found if i.get('answer')}


def summary(found, numbered, effects, components):
    """The first table: the doubts that change a result most. Then how many of the others have no number, and why."""
    clear = [i for i in found if (i['size'] or 0) >= CLEAR]
    text = '\n## Which of these change a result?\n\n'
    text += f"{len(clear)} of the {len(found)} change a yearly result of one of our buildings by {CLEAR:.0%} or more. " + (f'These are the {MOST} largest. ' if len(clear) > MOST else 'The largest come first. ')
    text += 'The first column is the number of the full entry below. **Another building can react otherwise**, above all one with other equipment.\n'
    if clear:
        text += '\n| Entry | Question | Doubt | Largest change |\n| --- | --- | --- | --- |\n'
        text += ''.join(f"| {numbered[i['lead']]} | {cell(i['question'])}<br>[{line(components[i['lead'].split('.')[0]]['title'])}](components/{i['lead'].split('.')[0]}.yaml) | {i['doubt']['level']} | {effects.largest(i['numbers'])} |\n"
                        for i in clear[:MOST])
    why = lambda *starts: sum(i['size'] is None and i['effect'].startswith(starts) for i in found)
    small = [i for i in found if i['size'] is not None and i['size'] < CLEAR]
    never = sum(i['effect'].startswith('Measured, but') for i in small)
    rows = [(len(small) - never, f'Measured: less than {CLEAR:.0%} in every building'), (never, 'Measured, but none of our buildings comes where it matters'),
            (why('Not measured'), 'No number: none of our buildings has this equipment or this use'), (why('No number'), 'No number: it is about an input, which the project or the program gives'),
            (why('Not calculated: the difference'), 'No number: the difference lies in another component'), (why('Not calculated: this option'), 'No number: the other answer has no formula'),
            (sum(i['size'] is None for i in found) - why('Not measured', 'No number', 'Not calculated'), 'No number: with the other answer the calculation stops')]
    return text + '\nThe others:\n\n| Questions | What we know of the effect |\n| --- | --- |\n' + ''.join(f'| {n} | {what} |\n' for n, what in rows if n)


def link(member, components, key_only=False):
    component, key = member.split('.')
    return f"[{line(components[component]['title'])}](components/{component}.yaml), `{key}`"


def entry(number, item, components):
    level, sign = item['doubt']['level'], item['doubt']['sign']
    text = f"\n### {number}. {line(item['question'])}\n\n**We follow:** {line(item['follows'])}\n\n**The other answer:** {line(item['other'])}\n\n"
    text += f"**What speaks for it:** {line(item['doubt']['against'])}\n\n**Doubt:** {level}: {SIGNS[sign][1]}.\n\n**Effect:** {item['effect']}\n\n"
    if len(item['members']) > 1:
        text += f"**Changes together** (`{item['name']}` in questions.yaml):\n\n" + ''.join(f'- {link(m, components)}\n' for m in item['members'])
    else:
        together = [f'`{c}.{r}` = `{o}`' for c, choices in (item.get('with') or {}).items() for r, o in choices.items()]
        text += f"**Where:** {link(item['lead'], components)} = `{item['doubt']['would_choose']}`." + (f" Goes with {', '.join(together)}." if together else '') + '\n'
    return text


def cell(text, most=230):
    """A text for a table: whole sentences while they fit."""
    text = line(text).replace('|', '/')
    if len(text) <= most:
        return text
    short = ''
    for part in re.split(r'(?<=[.;:?]) ', text):
        if len(short) + len(part) > most:
            break
        short += part + ' '
    return short.strip(' :;') or text[:text.rfind(' ', 0, most)] + ' …'


def table(found, components):
    text = '\n| Question | We follow | What speaks for the other answer | Doubt | Effect |\n| --- | --- | --- | --- | --- |\n'
    for item in found:
        where = f"`{item['name']}`, {len(item['members'])} places, among them [{item['lead']}](components/{item['lead'].split('.')[0]}.yaml)" if len(item['members']) > 1 \
            else f"[{item['lead']}](components/{item['lead'].split('.')[0]}.yaml) = `{item['doubt']['would_choose']}`"
        text += f"| {cell(item['question'])}<br>{where} | {cell(item['follows'])} | {cell(item['doubt']['against'], 400)} | {item['doubt']['level']}, `{item['doubt']['sign']}` | {cell(item['effect'], 400)} |\n"
    return text


def without_doubt(components, questions, effects, doubted):
    """Options with a clear effect in readings for which no doubt is recorded."""
    rows = []
    for name, found in effects.data['options'].items():
        member, option = name.split('=')
        component, key = member.split('.')
        reading = (components.get(component, {}).get('readings') or {}).get(key)
        if reading is None or option not in reading['options'] or member in doubted or option == reading['chosen']:
            continue
        size = effects.share(found)
        if size is not None and size >= CLEAR:
            rows.append((-size, f"| {cell(reading['question'])}<br>[{member}](components/{component}.yaml) = `{option}` | {cell(reading['options'][reading['chosen']]['says'])} "
                                f"| {cell(reading['options'][option]['says'])} | {effects.words(found, [component])} |\n"))
    return [row for _, row in sorted(rows)]


def render(components=None, questions=None, data=None, others=None):
    components, questions = components or load_components(), load_questions() if questions is None else questions
    more = SPEC / 'year' / 'effects-doubts.json'
    if data is None and others is None and more.exists():
        others = json.loads(more.read_text(encoding='utf8'))
    effects = Effects(data or json.loads((SPEC / 'year' / 'effects.json').read_text(encoding='utf8')), components, others)
    found = items(components, questions, effects)
    high = lambda i: i['doubt']['level'] == 'high'
    clear = [i for i in found if (i['size'] or 0) >= CLEAR]
    unknown = [i for i in found if i['size'] is None and high(i)]
    rest = [i for i in found if (i['size'] or 0) < CLEAR and i not in unknown]
    first, second = [i for i in clear if high(i)], [i for i in clear if not high(i)]
    small = [i for i in rest if i['size'] is not None]
    others = [i for i in rest if i['size'] is None]
    doubts = [r['doubt'] for data in components.values() for r in (data.get('readings') or {}).values() if r.get('doubt')]
    total = sum(len(data.get('readings') or {}) for data in components.values())
    text = HEAD + f"\nOf {total:,} readings {len(doubts)} have a doubt: {sum(d['level'] == 'high' for d in doubts)} high and {sum(d['level'] == 'medium' for d in doubts)} medium. "
    text += f'Readings that rest on the same question count as one here, which leaves {len(found)}.\n'
    text += summary(found, {i['lead']: n for n, i in enumerate(first + second, 1)}, effects, components)
    text += '\n## What the levels mean\n\n| Level | Sign | Meaning | Readings |\n| --- | --- | --- | --- |\n'
    text += ''.join(f"| {level} | `{sign}` | {meaning[0].upper()}{meaning[1:]} | {sum(d['sign'] == sign for d in doubts)} |\n" for sign, (level, meaning) in SIGNS.items())
    text += '\nMeasured: ' + ' And '.join(line(file['about']) for file in effects.files) + '\n'
    old = effects.old(components)
    if old:
        text += f"\n**{len(old)} components have changed since:** {', '.join(old)}. Measure again with `tools/option_effects.py`.\n"
    text += f'\n## Strong evidence for another answer, and a clear effect\n\nThe effect is {CLEAR:.0%} of a yearly result or more in at least one building. The largest come first.\n'
    text += ''.join(entry(n, i, components) for n, i in enumerate(first, 1)) or '\nNone.\n'
    text += '\n## Weaker evidence, and a clear effect\n'
    text += ''.join(entry(n, i, components) for n, i in enumerate(second, len(first) + 1)) or '\nNone.\n'
    text += '\n## Strong evidence, effect unknown\n\nThe buildings do not have this, the answer has no formula, or the calculation stops.\n' + table(unknown, components)
    text += '\n## Small effect, or none in our buildings\n\nIt can be larger in another building.\n' + table(small, components)
    text += '\n## Weaker evidence, effect unknown\n' + table(others, components)
    doubted = {f'{c}.{k}' for c, data in components.items() for k, r in (data.get('readings') or {}).items() if r.get('doubt')}
    rows = without_doubt(components, questions, effects, doubted)
    text += '\n## A clear effect, but no evidence for the other answer\n\nHere we see no real doubt. They are listed because a wrong answer would cost most.\n'
    return text + '\n| Question | We follow | The other answer | Effect |\n| --- | --- | --- | --- |\n' + ''.join(rows)


if __name__ == '__main__':
    target, text = SPEC / 'DOUBTS.md', render()
    if '--check' in sys.argv[1:]:
        if not target.exists() or target.read_text(encoding='utf8') != text:
            sys.exit('spec/DOUBTS.md is out of date: run python3 spec/tools/doubts.py')
        print('DOUBTS.md: ok')
    else:
        target.write_text(text, encoding='utf8')
