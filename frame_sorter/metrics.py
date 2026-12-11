"""Frame scoring rules. Each function returns one score per RGB frame."""

import numpy as np


def brightness(frames):
    red, green, blue = np.moveaxis(frames, -1, 0)
    return (0.2126 * red + 0.7152 * green + 0.0722 * blue).mean(axis=(1, 2))


def yellow(frames):
    red, green, blue = np.moveaxis(frames.astype(np.int16), -1, 0)
    return np.maximum(np.minimum(red, green) - blue, 0).mean(axis=(1, 2))


def blue(frames):
    red, green, blue_channel = np.moveaxis(frames.astype(np.int16), -1, 0)
    return np.maximum(blue_channel - np.maximum(red, green), 0).mean(axis=(1, 2))


METRICS = {"brightness": brightness, "yellow": yellow, "blue": blue}
