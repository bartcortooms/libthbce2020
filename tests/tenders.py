"""Check private tender records. No weather or annual simulation is involved."""
import argparse
import hashlib
import json
from decimal import Decimal
from pathlib import Path

from defusedxml.ElementTree import parse

CASES = json.loads(Path(__file__).with_suffix(".json").read_text())
DIRECTORY = Path(__file__).resolve().parents[1] / ".local" / "tenders"
GROUPS = ("Sortie_Batiment_D_Collection/Sortie_Batiment_D/"
          "Sortie_Zone_D_Collection/Sortie_Zone_D/"
          "Sortie_Groupe_D_Collection/Sortie_Groupe_D")


def field(node, name):
    items = node.findall(name)
    if len(items) != 1 or not items[0].text:
        raise ValueError(f"Expected one populated {name}")
    return items[0].text.strip()


def comfort(group):
    index = int(field(group, "Index"))
    dh = Decimal(field(group, "O_NbDegresHeures"))
    counts = tuple(int(field(group, "O_Nb_h_inconf" + suffix))
                   for suffix in ("", "_1", "_2"))
    if not dh.is_finite() or dh < 0 or not 8760 >= counts[0] >= counts[1] >= counts[2] >= 0:
        raise ValueError("Invalid discomfort result")
    return index, (dh, *counts)


def study(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != path.stem:
        raise ValueError("The XML digest differs from its filename")
    tree = parse(path, forbid_dtd=True)
    for node in tree.iter():
        node.tag = node.tag.split("}")[-1]
    records = list(tree.iter("RSET"))
    if len(records) != 1:
        raise ValueError("Expected one RSET record")
    record = records[0]
    version = field(record, "Entree_Projet/Version")
    if version != field(record, "Sortie_Projet/Version"):
        raise ValueError("Different input and output editions")
    output = record.find("Sortie_Projet")
    groups = output.findall(GROUPS)
    values = dict(map(comfort, groups))
    if not groups or len(values) != len(groups):
        raise ValueError("Missing or repeated discomfort group index")
    # Some documents repeat a subset in a separate project summary.
    for index, result in map(comfort, output.findall("Groupe_Inconf_Collection/Sortie_Groupe_D")):
        if values.get(index) != result:
            raise ValueError("Project summary disagrees with detailed group")
    return f"{version}/{len(groups)}"


def check(case):
    directory = DIRECTORY / case
    expected = CASES[case]
    if expected == "report":
        with (directory / "report.pdf").open("rb") as stream:
            if stream.read(5) != b"%PDF-":
                raise ValueError("Missing report header")
        return "PDF present, manual review required"
    actual = [study(path) for path in sorted(directory.glob("*.xml"))]
    if sorted(actual) != sorted(expected):
        raise ValueError("Unexpected editions or group counts")
    return f"{len(actual)} XML record(s) checked"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", nargs="?", choices=CASES)
    selected = parser.parse_args().case
    failed = False
    for name in ([selected] if selected else CASES):
        try:
            print(name, check(name))
        except (OSError, ValueError, ArithmeticError, SyntaxError) as error:
            failed = True
            print(name, "Check failed", type(error).__name__)
    raise SystemExit(int(failed))
