# Frame Sorter

Make a silent video with its frames reordered by brightness, yellow, or blue. This is a portable version of the scoring and rendering workflow used for the Shrek and Bee Movie edits. Supply a video file of your own.

## Browser

Open the GitHub Pages site, choose a video, pick a sort, and click **Sort video**. Enter a positive number for output FPS and playback speed. Decimals work for both, such as `29.97` FPS and `2.5`× speed. Leave FPS blank to use the source's average FPS. Speed defaults to `1`×, and values below `1` slow the video down.

Choose an export quality before sorting:

- **Compressed video** saves a smaller, silent H.264 MP4 or WebM and fits the video within 1280×720.
- **Full quality** saves the selected frames at their source display size as lossless PNG in a silent MOV. This preserves the browser's decoded 8-bit RGB pixels. The MOV can be much larger and is available as a download for a compatible player or editor.

The page reads the selected file locally. Start with a short H.264 MP4 in Chrome or Edge. The browser page uses WebCodecs and loads a pinned version of [Mediabunny](https://mediabunny.dev/) from jsDelivr. It needs HTTPS or localhost. Use Python for long clips or source files that exceed browser memory.

To run locally from the repository root:

```sh
python -m http.server 8000 --directory docs
```

Open `http://localhost:8000/`. To publish on [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), choose **Settings → Pages → Deploy from a branch**, then select `main` and `/docs`. The page needs no build step or server code.

## Python

Install Python 3.10+ and FFmpeg with `libx264` and `ffprobe` available on your `PATH`. Install the Python dependency from the repository root:

```sh
python -m pip install -r requirements.txt
```

Darkest to brightest at the source FPS and runtime:

```sh
python -m frame_sorter input.mp4 brightness.mp4
```

Least to most yellow, 60 fps, twice as fast:

```sh
python -m frame_sorter input.mp4 yellow.mp4 --sort yellow --fps 60 --speed 2
```

Least to most blue at the source FPS and runtime:

```sh
python -m frame_sorter input.mp4 blue.mp4 --sort blue
```

Use `--duration` instead of `--speed` to specify output seconds. Use `--end` to stop reading at a source timestamp, in seconds. Run `python -m frame_sorter --help` for the options.

Compressed MP4 is the Python default. To preserve the selected frames at their original decoded dimensions, export a lossless RGB PNG MOV:

```sh
python -m frame_sorter input.mp4 yellow.mov --sort yellow --quality lossless
```

Lossless export preserves the RGB values produced during decoding and conversion. Screen resolution, bit depth, and frame selection still depend on the input and the timing settings. Choose a new output path with the matching extension.

## How it works

1. `frame_sorter/analysis.py` decodes the video in presentation order using 64×36 RGB proxies. `metrics.py` averages the pixel scores across each proxy. Brightness uses BT.709 luma, yellow uses `max(min(R, G) - B, 0)`, and blue uses `max(B - max(R, G), 0)`.
2. `frame_sorter/timeline.py` ranks the scores, keeps the input order for ties, and picks evenly spaced ranks for the requested output FPS and length. A shorter result may drop frames. A higher frame count may repeat frames.
3. `frame_sorter/encoding.py` extracts the chosen frames at output resolution and gives FFmpeg the reordered image sequence to encode. The Python and browser versions both export silent video.

Put custom scoring functions in `frame_sorter/metrics.py` and register them in `METRICS`. The browser's equivalent lives in `docs/metrics.js`.
