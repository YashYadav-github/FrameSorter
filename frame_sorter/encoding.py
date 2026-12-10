"""Extract the chosen frames and write the ordered sequence as a silent video."""

import os
import shutil
import subprocess
import tempfile
from pathlib import Path

import numpy as np

from .analysis import video_input


def selection_filter(indices):
    """A balanced expression keeps selection quick even for long inputs."""
    boundaries = np.flatnonzero(np.diff(indices) > 1) + 1
    ranges = [(int(group[0]), int(group[-1])) for group in np.split(indices, boundaries)]

    def expression(start, stop):
        if start == stop:
            return "0"
        mid = (start + stop) // 2
        first, last = ranges[mid]
        before = expression(start, mid)
        after = expression(mid + 1, stop)
        return f"if(lt(n,{first}),{before},if(lte(n,{last}),1,{after}))"

    return f"select='{expression(0, len(ranges))}'"


def encode(ffmpeg, source, output, selected, fps, end=None, *, lossless=False):
    unique = np.unique(selected)
    help_text = subprocess.run([ffmpeg, "-hide_banner", "-h", "full"],
                               check=True, capture_output=True, text=True).stdout
    option = "-filter_script:v" if "-filter_script" in help_text else "-/filter:v"
    with tempfile.TemporaryDirectory(prefix="frame-sorter-") as name:
        root = Path(name)
        source_order = root / "source"
        output_order = root / "ordered"
        source_order.mkdir()
        output_order.mkdir()
        filters = root / "select.txt"
        selection = selection_filter(unique)
        if lossless:
            extension = "png"
            still_options = ["-pix_fmt", "rgb48be", "-compression_level", "3"]
            video_options = ["-c:v", "copy"]
        else:
            extension = "jpg"
            still_options = ["-q:v", "2"]
            # Adjust non-square pixels and align the dimensions for yuv420p.
            selection += ",scale=w='max(2,trunc(iw*sar/2)*2)':h='max(2,trunc(ih/2)*2)',setsar=1"
            video_options = ["-c:v", "libx264", "-preset", "fast", "-crf", "18", "-pix_fmt", "yuv420p"]
        pattern = f"%08d.{extension}"
        filters.write_text(f"{selection}\n", encoding="utf-8")
        subprocess.run([
            ffmpeg, "-v", "error", *video_input(source, end), option, str(filters),
            "-fps_mode", "passthrough", "-frames:v", str(len(unique)),
            *still_options, str(source_order / pattern),
        ], check=True)
        original = sorted(source_order.glob(f"*.{extension}"))
        if len(original) != len(unique):
            raise ValueError(f"Expected {len(unique)} selected frames, extracted {len(original)}.")
        files = dict(zip(unique, original))
        for index, source_index in enumerate(selected, 1):
            destination = output_order / f"{index:08d}.{extension}"
            try:
                os.link(files[source_index], destination)
            except OSError:
                shutil.copyfile(files[source_index], destination)
        subprocess.run([
            ffmpeg, "-v", "error", "-n", "-framerate", str(fps),
            "-i", str(output_order / pattern), "-an", *video_options,
            "-movflags", "+faststart", str(output),
        ], check=True)
