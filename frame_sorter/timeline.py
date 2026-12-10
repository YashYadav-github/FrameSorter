"""Sort frames and plan the output count independently of encoding."""

import math

import numpy as np


def make_timeline(scores, source_fps, output_fps, speed=1, duration=None):
    seconds = duration if duration is not None else len(scores) / float(source_fps) / speed
    count = max(1, math.floor(seconds * float(output_fps) + 0.5))
    order = np.argsort(scores, kind="stable")
    if count == 1:
        return order[-1:]
    positions = np.floor(np.linspace(0, len(order) - 1, count) + 0.5).astype(np.intp)
    return order[positions]
