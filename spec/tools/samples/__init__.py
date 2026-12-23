"""Inputs for each component: samples/<component_id>.py has draw(rng), for random inputs, and NAMED, for chosen ones."""
import importlib


def pick(rng, low, high, digits=1):
    """A number with few digits, so that a printed case can be redone by hand."""
    return str(round(rng.uniform(low, high), digits))


def of(component_id):
    return importlib.import_module('samples.' + component_id.replace('-', '_'))
