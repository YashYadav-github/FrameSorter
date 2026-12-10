"""Command-line entry point for Frame Sorter."""

import argparse
import math
import subprocess
from fractions import Fraction
from pathlib import Path

from .analysis import analyze, source_fps
from .encoding import encode
from .metrics import METRICS
from .timeline import make_timeline


def positive_rate(value):
    try:
        rate = Fraction(value)
    except (ValueError, ZeroDivisionError) as error:
        raise argparse.ArgumentTypeError("Use a positive frame rate, such as 60 or 24000/1001.") from error
    if rate <= 0:
        raise argparse.ArgumentTypeError("Frame rate must be positive.")
    return rate


def positive_number(value):
    number = float(value)
    if not math.isfinite(number) or number <= 0:
        raise argparse.ArgumentTypeError("Use a finite positive number.")
    return number


def main():
    parser = argparse.ArgumentParser(description="Sort a video by brightness or yellow and save a silent video.")
    parser.add_argument("input", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sort", choices=METRICS, default="brightness")
    parser.add_argument("--quality", choices=("compressed", "lossless"), default="compressed",
                        help="Compressed H.264 .mp4 (default) or full-size lossless PNG .mov.")
    parser.add_argument("--fps", type=positive_rate, help="Output FPS, or omit to use source FPS.")
    parser.add_argument("--source-fps", type=positive_rate, help="Override source FPS if needed.")
    timing = parser.add_mutually_exclusive_group()
    timing.add_argument("--speed", type=positive_number, default=1, help="Playback speed, default 1.")
    timing.add_argument("--duration", type=positive_number, help="Target output seconds.")
    parser.add_argument("--end", type=positive_number, help="Stop reading source at this many seconds.")
    parser.add_argument("--ffmpeg", default="ffmpeg")
    parser.add_argument("--ffprobe", default="ffprobe")
    args = parser.parse_args()
    if not args.input.is_file():
        parser.error(f"Input file does not exist: {args.input}")
    lossless = args.quality == "lossless"
    suffix = ".mov" if lossless else ".mp4"
    if args.output.suffix.lower() != suffix or args.output.exists():
        parser.error(f"Choose a new {suffix} output path for {args.quality} quality.")
    try:
        original_fps = args.source_fps or source_fps(args.ffprobe, args.input)
        fps = args.fps or original_fps
        print(f"Scoring frames by {args.sort}…", flush=True)
        scores = analyze(args.ffmpeg, args.input, args.sort, args.end)
        selected = make_timeline(scores, original_fps, fps, args.speed, args.duration)
        print(f"Encoding {len(selected):,} frames from {len(scores):,} scores at {fps} fps…", flush=True)
        args.output.parent.mkdir(parents=True, exist_ok=True)
        encode(args.ffmpeg, args.input, args.output, selected, fps, args.end, lossless=lossless)
    except (OSError, ValueError, subprocess.CalledProcessError) as error:
        parser.exit(1, f"Frame Sorter: {error}\n")
    print(f"Saved {args.output} ({len(selected) / float(fps):.3f} seconds).")


if __name__ == "__main__":
    main()
