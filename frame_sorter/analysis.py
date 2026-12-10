"""Decode small RGB proxies and score frames in their original order."""

import json
import subprocess
from fractions import Fraction

import numpy as np

from .metrics import METRICS

WIDTH, HEIGHT = 64, 36


def source_fps(ffprobe, source):
    probe = subprocess.run([
        ffprobe, "-v", "error", "-select_streams", "V:0",
        "-show_entries", "stream=avg_frame_rate,r_frame_rate", "-of", "json", str(source),
    ], check=True, capture_output=True, text=True)
    streams = json.loads(probe.stdout)["streams"]
    if not streams:
        raise ValueError("No video stream found.")
    for field in ("avg_frame_rate", "r_frame_rate"):
        try:
            rate = Fraction(streams[0].get(field, "0"))
        except (ValueError, ZeroDivisionError):
            continue
        if rate > 0:
            return rate
    raise ValueError("Could not determine source FPS. Pass --source-fps explicitly.")


def video_input(source, end):
    limit = ["-t", str(end)] if end is not None else []
    return [*limit, "-i", str(source), "-map", "0:V:0", "-an", "-sn", "-dn"]


def analyze(ffmpeg, source, metric, end=None):
    command = [
        ffmpeg, "-v", "error", *video_input(source, end),
        "-vf", f"scale={WIDTH}:{HEIGHT}:flags=area,format=rgb24",
        "-fps_mode", "passthrough", "-f", "rawvideo", "pipe:1",
    ]
    frame_bytes = WIDTH * HEIGHT * 3
    parts = []
    with subprocess.Popen(command, stdout=subprocess.PIPE) as process:
        while chunk := process.stdout.read(frame_bytes * 256):
            if len(chunk) % frame_bytes:
                raise ValueError("The video decoder returned an incomplete frame.")
            frames = np.frombuffer(chunk, dtype=np.uint8).reshape(-1, HEIGHT, WIDTH, 3)
            parts.append(METRICS[metric](frames))
        if process.wait():
            raise subprocess.CalledProcessError(process.returncode, command)
    if not parts:
        raise ValueError("No frames were decoded.")
    return np.concatenate(parts)
